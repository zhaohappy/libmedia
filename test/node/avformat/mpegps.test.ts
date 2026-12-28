import { expect, test } from 'vitest'
import { getPictureTimestamps } from '../../../packages/avformat/src/formats/mpegts/mpegps'

function picture(order: number) {
  return Uint8Array.of(0, 0, 1, 0, order >> 2, (order & 3) << 6)
}

test('four pictures use offsets 0, 1, 2, 3 from the first PES timestamp', () => {
  const times = getPictureTimestamps(
    [40, 41, 42, 43].map(picture),
    0n,
    3600n,
    14400n,
    18000n
  )

  expect(times.map((t) => t.dts)).toEqual([0n, 3600n, 7200n, 10800n])
  expect(times.map((t) => t.pts)).toEqual([3600n, 7200n, 10800n, 14400n])
})

test('presentation order can differ from decode order across an open GOP', () => {
  const group = Uint8Array.of(0, 0, 1, 0xb8, 0, 0, 0, 0, ...picture(2))
  const pictures = [picture(9), picture(7), picture(8), group, picture(0), picture(1)]

  const times = getPictureTimestamps(
    pictures,
    36000n,
    46800n,
    57600n,
    68400n
  )

  expect(times.map((t) => t.pts)).toEqual([
    46800n,
    39600n,
    43200n,
    57600n,
    50400n,
    54000n
  ])
})

test('truncated headers and invalid references fall back to interpolation without accumulating rounding errors', () => {
  const pictures = [picture(0), picture(1023), picture(2).subarray(0, 5), picture(3)]

  const times = getPictureTimestamps(pictures, 0n, 0n, 15015n, 15015n)

  expect(times.map((t) => t.dts)).toEqual([0n, 3753n, 7507n, 11261n])
  expect(times.map((t) => t.pts)).toEqual([0n, 3753n, 7507n, 11261n])
})
