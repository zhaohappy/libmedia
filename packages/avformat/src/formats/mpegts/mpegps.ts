/*
 * libmedia mpegps identify defined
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

export const MAX_SYNC_SIZE = 100000

export const enum MpegpsStreamId {
  AUDIO_ID = 0xc0,
  VIDEO_ID = 0xe0,
  H264_ID = 0xe2,
  AC3_ID = 0x80,
  DTS_ID = 0x88,
  LPCM_ID = 0xa0,
  SUB_ID = 0x20
}

export const enum MpegpsStartCode {
  PACK_START = 0x1ba,
  SYSTEM_HEADER_START = 0x1bb,
  PADDING_STREAM = 0x1be,
  PRIVATE_STREAM_1 = 0x1bd,
  PRIVATE_STREAM_2 = 0x1bf,
  PROGRAM_STREAM_MAP = 0x1bc
}

/**
 * 同一对 PES 时间戳之间可能有多帧。DTS 按解码顺序插值，
 * 有 B 帧时 PTS 则要按图像头里的 temporal_reference 计算。
 */
export function getPictureTimestamps(
  pictures: Uint8Array[],
  firstDts: bigint,
  firstPts: bigint,
  nextDts: bigint,
  nextPts: bigint
) {
  const count = BigInt(pictures.length)
  const span = nextDts - firstDts
  const ticks = (n: number) => span * BigInt(n) / count
  let groupStart: bigint

  return pictures.map((data, index) => {
    const dts = firstDts + ticks(index)
    let pts = firstPts + (nextPts - firstPts) * BigInt(index) / count

    for (let i = 0; i + 5 < data.length; i++) {
      if (data[i] || data[i + 1] || data[i + 2] !== 1) {
        continue
      }
      const code = data[i + 3]
      if (code === 0xb8 && index > 0) {
        // 新 GOP 的第一个参考帧可能先于显示顺序更早的 B 帧解码。
        groupStart = dts + ticks(1)
      }
      if (code !== 0) {
        continue
      }
      const order = (data[i + 4] << 2) | (data[i + 5] >> 6)
      if (index === 0) {
        groupStart = firstPts - ticks(order)
      }
      else if (groupStart !== undefined && span > 0n) {
        const time = groupStart + ticks(order)
        // 允许 1 tick 的取整误差。损坏的序号可能让画面停顿数秒，退回插值。
        if (time >= dts - 1n && time <= dts + 90000n) {
          pts = time
        }
      }
      break
    }
    return { dts, pts }
  })
}
