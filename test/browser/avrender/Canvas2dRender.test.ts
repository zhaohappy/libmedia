import { afterEach, describe, expect, test } from 'vitest'
import { RenderMode, CanvasImageRender, type CanvasImageRenderOptions } from '@libmedia/avrender'
import { support } from '@libmedia/common'

type Pixel = [number, number, number, number]

const RED: Pixel = [255, 0, 0, 255]
const GREEN: Pixel = [0, 255, 0, 255]
const BLUE: Pixel = [0, 0, 255, 255]
const YELLOW: Pixel = [255, 255, 0, 255]
const GRAY: Pixel = [128, 128, 128, 255]
const BLACK: Pixel = [0, 0, 0, 255]
const TRANSPARENT: Pixel = [0, 0, 0, 0]

const renders: CanvasImageRender[] = []
const frames: VideoFrame[] = []

function createRender(width: number, height: number, options: Partial<CanvasImageRenderOptions> = {}) {
  const canvas = new OffscreenCanvas(width, height)
  const render = new CanvasImageRender(canvas, {
    devicePixelRatio: 1,
    renderMode: RenderMode.FIT,
    ...options
  })
  renders.push(render)
  return { canvas, render }
}

function createFrame(width: number, height: number, pixelAt: (x: number, y: number) => Pixel): VideoFrame {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(pixelAt(x, y), (y * width + x) * 4)
    }
  }
  const frame = new VideoFrame(data, {
    format: 'RGBA',
    codedWidth: width,
    codedHeight: height,
    timestamp: 0
  })
  frames.push(frame)
  return frame
}

function solidFrame(width: number, height: number, color: Pixel): VideoFrame {
  return createFrame(width, height, () => color)
}

function readPixel(canvas: HTMLCanvasElement | OffscreenCanvas, x: number, y: number): Pixel {
  const context = (canvas instanceof OffscreenCanvas
    ? canvas.getContext('2d')
    : canvas.getContext('2d')) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  const data = context.getImageData(x, y, 1, 1).data
  return [data[0], data[1], data[2], data[3]]
}

function expectPixel(canvas: HTMLCanvasElement | OffscreenCanvas, x: number, y: number, expected: Pixel, tolerance = 4) {
  const actual = readPixel(canvas, x, y)
  const message = `pixel (${x}, ${y}) expected [${expected.join(', ')}] but got [${actual.join(', ')}]`
  expect(actual.every((value, index) => Math.abs(value - expected[index]) <= tolerance), message).toBe(true)
}

function expectTransparent(canvas: HTMLCanvasElement | OffscreenCanvas, x: number, y: number) {
  expectPixel(canvas, x, y, TRANSPARENT, 2)
}

afterEach(() => {
  renders.forEach((render) => render.destroy())
  renders.length = 0
  frames.forEach((frame) => frame.close())
  frames.length = 0
})

describe('CanvasImageRender', () => {

  test('should only support VideoFrame and ImageBitmap', async () => {
    expect(CanvasImageRender.isSupport(createFrame(4, 4, () => RED))).toBe(true)
    const bitmap = await createImageBitmap(new ImageData(4, 4))
    expect(CanvasImageRender.isSupport(bitmap)).toBe(true)
    bitmap.close()
    expect(CanvasImageRender.isSupport({} as unknown as VideoFrame)).toBe(false)
    expect(CanvasImageRender.isSupport(0 as unknown as VideoFrame)).toBe(false)
  })

  test('init() creates the 2d context and render() draws the frame', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()

    render.render(solidFrame(100, 100, BLUE))

    expectPixel(canvas, 5, 5, BLUE)
    expectPixel(canvas, 50, 50, BLUE)
    expectPixel(canvas, 95, 95, BLUE)
    expect(render.getVideoWidth()).toBe(100)
    expect(render.getVideoHeight()).toBe(100)
  })

  test('renders a frame into a HTMLCanvasElement', async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 100
    canvas.height = 100
    const render = new CanvasImageRender(canvas, {
      devicePixelRatio: 1,
      renderMode: RenderMode.FIT
    })
    renders.push(render)
    await render.init()

    render.render(solidFrame(100, 100, GREEN))

    expectPixel(canvas, 50, 50, GREEN)
  })

  test('init() with a HDR colorSpace option still renders', async () => {
    const { canvas, render } = createRender(100, 100, { colorSpace: 'rec2100-pq' })
    await expect(render.init()).resolves.toBeUndefined()

    render.render(solidFrame(100, 100, GRAY))

    expectPixel(canvas, 50, 50, GRAY, 8)
  })

  test('FIT mode letterboxes the frame into the canvas', async () => {
    const { canvas, render } = createRender(200, 100)
    await render.init()

    render.render(solidFrame(100, 100, BLUE))

    expectTransparent(canvas, 25, 50)
    expectPixel(canvas, 100, 50, BLUE)
    expectTransparent(canvas, 175, 50)
  })

  test('FILL mode stretches the frame to cover the canvas', async () => {
    const { canvas, render } = createRender(200, 100, { renderMode: RenderMode.FILL })
    await render.init()

    render.render(solidFrame(100, 100, BLUE))

    expectPixel(canvas, 10, 10, BLUE)
    expectPixel(canvas, 100, 50, BLUE)
    expectPixel(canvas, 190, 90, BLUE)
  })

  test('setRenderMode() relayouts the canvas', async () => {
    const { canvas, render } = createRender(200, 100)
    await render.init()
    const frame = solidFrame(100, 100, BLUE)

    render.render(frame)
    expectTransparent(canvas, 10, 10)

    render.setRenderMode(RenderMode.FILL)
    render.render(frame)
    expectPixel(canvas, 10, 10, BLUE)
    expectPixel(canvas, 190, 90, BLUE)

    render.setRenderMode(RenderMode.FIT)
    render.render(frame)
    expectTransparent(canvas, 10, 10)
    expectPixel(canvas, 100, 50, BLUE)
  })

  test('clear() clears the canvas', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    render.render(solidFrame(100, 100, BLUE))
    expectPixel(canvas, 50, 50, BLUE)

    render.clear()

    expectTransparent(canvas, 50, 50)
  })

  test('viewport() resizes the canvas and recomputes the layout', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    const frame = solidFrame(100, 100, BLUE)
    render.render(frame)
    expectPixel(canvas, 50, 50, BLUE)

    render.viewport(200, 100)
    expect(canvas.width).toBe(200)
    expect(canvas.height).toBe(100)

    render.render(frame)
    expectTransparent(canvas, 25, 50)
    expectPixel(canvas, 100, 50, BLUE)
    expectTransparent(canvas, 175, 50)

    // same size is a no-op, the rendered content is kept
    render.viewport(200, 100)
    expectPixel(canvas, 100, 50, BLUE)
  })

  test('computes the padding in device pixels', async () => {
    const canvas = new OffscreenCanvas(200, 100)
    const render = new CanvasImageRender(canvas, {
      devicePixelRatio: 2,
      renderMode: RenderMode.FIT
    })
    renders.push(render)
    render.viewport(100, 50)
    await render.init()

    render.render(solidFrame(100, 100, BLUE))

    expectTransparent(canvas, 10, 50)
    expectPixel(canvas, 100, 50, BLUE)
    expectTransparent(canvas, 190, 50)
  })

  test('recomputes the layout when the frame size changes', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    render.render(solidFrame(100, 100, RED))
    expectPixel(canvas, 50, 50, RED)

    render.render(solidFrame(100, 50, BLUE))

    expect(render.getVideoWidth()).toBe(100)
    expect(render.getVideoHeight()).toBe(50)
    expectTransparent(canvas, 50, 10)
    expectPixel(canvas, 50, 50, BLUE)
    expectTransparent(canvas, 50, 90)
  })


  test('setRotate() rotates the frame around the canvas center', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    const frame = createFrame(100, 100, (x) => (x < 50 ? RED : BLUE))

    render.render(frame)
    expectPixel(canvas, 10, 50, RED)
    expectPixel(canvas, 90, 50, BLUE)

    render.setRotate(90)
    render.render(frame)
    expectPixel(canvas, 50, 10, RED)
    expectPixel(canvas, 50, 90, BLUE)

    // the same angle is ignored and keeps the rendered content
    render.setRotate(90)
    expectPixel(canvas, 50, 10, RED)

    render.setRotate(180)
    render.render(frame)
    expectPixel(canvas, 10, 50, BLUE)
    expectPixel(canvas, 90, 50, RED)
  })

  test('mirrors the frame when flipping', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    const horizontalFrame = createFrame(100, 100, (x) => (x < 50 ? RED : BLUE))

    render.render(horizontalFrame)
    expectPixel(canvas, 10, 50, RED)
    expectPixel(canvas, 90, 50, BLUE)

    render.enableHorizontalFlip(true)
    render.render(horizontalFrame)
    expectPixel(canvas, 10, 50, BLUE)
    expectPixel(canvas, 90, 50, RED)

    render.enableHorizontalFlip(false)
    render.render(horizontalFrame)
    expectPixel(canvas, 10, 50, RED)
    expectPixel(canvas, 90, 50, BLUE)

    const verticalFrame = createFrame(100, 100, (x, y) => (y < 50 ? GREEN : YELLOW))
    render.render(verticalFrame)
    expectPixel(canvas, 50, 10, GREEN)
    expectPixel(canvas, 50, 90, YELLOW)

    render.enableVerticalFlip(true)
    render.render(verticalFrame)
    expectPixel(canvas, 50, 10, YELLOW)
    expectPixel(canvas, 50, 90, GREEN)
  })

  test('stretches the frame horizontally according to sar', async () => {
    const { canvas, render } = createRender(200, 100)
    await render.init()
    const frame = solidFrame(100, 100, BLUE)

    render.render(frame)
    expectTransparent(canvas, 10, 50)

    const { canvas: sarCanvas, render: sarRender } = createRender(200, 100, { sar: 2 })
    await sarRender.init()
    sarRender.render(frame)
    expectPixel(sarCanvas, 10, 50, BLUE)
    expectPixel(sarCanvas, 190, 50, BLUE)
  })

  test.skipIf(!support.offscreenCanvas || !support.webgl)('applies the alpha frame through the alpha mask', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    const frame = solidFrame(100, 100, GREEN)
    const alpha = createFrame(100, 100, (x) => (x < 50 ? RED : BLACK))

    render.render(frame, alpha)
    expectPixel(canvas, 25, 50, GREEN)
    expectTransparent(canvas, 75, 50)

    // the alpha mask is removed when a frame without alpha is rendered again
    render.render(frame)
    expectPixel(canvas, 75, 50, GREEN)
  })

  test('ignores frames after the context is lost', async () => {
    const { canvas, render } = createRender(100, 100)
    await render.init()
    const internals = render as unknown as { lost: boolean }
    internals.lost = true

    render.render(solidFrame(100, 100, BLUE))

    expect(render.getVideoWidth()).toBe(0)
    expect(render.getVideoHeight()).toBe(0)
    expectTransparent(canvas, 50, 50)
  })

  test('destroy() releases the context', async () => {
    const { render } = createRender(100, 100)
    await render.init()
    render.render(solidFrame(100, 100, BLUE))

    render.destroy()

    expect((render as unknown as { context: unknown }).context).toBeNull()
    expect(() => render.destroy()).not.toThrow()
  })
})

