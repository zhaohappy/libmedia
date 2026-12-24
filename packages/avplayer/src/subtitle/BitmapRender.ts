
/*
 * libmedia bitmap render
 *
 * 版权所有 (C) 2024 赵高兴
 * Copyright (C) 2024 Gaoxing Zhao
 *
 * 此文件是 libmedia 的一部分
 * This file is part of libmedia.
 * 
 * libmedia 是自由软件；您可以根据 GNU Lesser General Public License（GNU LGPL）3.1
 * 或任何其更新的版本条款重新分发或修改它
 * libmedia is free software; you can redistribute it and/or
 * modify it under the terms of the GNU Lesser General Public
 * License as published by the Free Software Foundation; either
 * version 3.1 of the License, or (at your option) any later version.
 * 
 * libmedia 希望能够为您提供帮助，但不提供任何明示或暗示的担保，包括但不限于适销性或特定用途的保证
 * 您应自行承担使用 libmedia 的风险，并且需要遵守 GNU Lesser General Public License 中的条款和条件。
 * libmedia is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
 * Lesser General Public License for more details.
 *
 */

import type { Render, RenderOptions } from './Render'
import {
  generateUUID,
  object
} from '@libmedia/common'

export interface BitmapEvent {
  Start: int64
  End: int64
  x: int32
  y: int32
  image: ImageData
  cropX: int32
  cropY: int32
  cropWidth: int32
  cropHeight: int32
  width?: int32
  height?: int32
}

export class BitmapRender implements Render {

  private options: Required<RenderOptions>

  private canvas: HTMLCanvasElement

  private list: BitmapEvent[] = []

  private context: CanvasRenderingContext2D

  constructor(dom: HTMLElement, options: Required<RenderOptions> = { container: dom.parentNode as HTMLElement, videoWidth: 320, videoHeight: 180 }) {
    this.options = object.extend({}, options)

    this.canvas = document.createElement('canvas')
    this.canvas.id = 'avplayer-bitmap-subtitle-canvas-' + generateUUID()
    this.canvas.className = 'avplayer-bitmap-subtitle-canvas'
    this.canvas.style.cssText = `
      width: 100%;
      height: auto;
      position: absolute;
      top: 50%;
      left: 0;
      transform: translateY(-50%);
    `
    this.canvas.ondragstart = () => false
    this.options.container.appendChild(this.canvas)
    this.canvas.width = options.videoWidth
    this.canvas.height = options.videoHeight

    this.context = this.canvas.getContext('2d')
  }

  private draw(events: BitmapEvent[]) {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    events.forEach((event) => {
      this.context.putImageData(
        event.image,
        event.x,
        event.y,
        event.cropX,
        event.cropY,
        event.cropWidth,
        event.cropHeight
      )
    })
  }

  public clear(pts: int64): boolean {

    this.list = this.list.filter((event) => {
      return event.End >= pts
    })

    this.draw(this.list)

    return !!this.list.length
  }

  public render(item: BitmapEvent): void {
    if (item.width
      && item.height
      && (item.width !== this.options.videoWidth
        || item.height !== this.options.videoHeight)
    ) {
      this.updateVideoResolution(item.width, item.height)
    }
    this.list.push(item)
    this.draw(this.list)
  }

  public updateVideoResolution(width: number, height: number) {
    this.options.videoWidth = width
    this.options.videoHeight = height
    this.canvas.width = this.options.videoWidth
    this.canvas.height = this.options.videoHeight
  }

  public clearAll() {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.list = []
  }

  public destroy() {
    this.clearAll()
    this.options.container.removeChild(this.canvas)
    this.canvas = null
    this.context = null
  }
}
