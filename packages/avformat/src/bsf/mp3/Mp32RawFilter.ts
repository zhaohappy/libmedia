/*
 * libmedia Mp32RawFilter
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

import AVBSFilter from '../AVBSFilter'
import * as frameHeader from '../../formats/mp3/frameHeader'

import {
  mapUint8Array,
  memcpyFromUint8Array
} from '@libmedia/cheap'

import {
  concatTypeArray
} from '@libmedia/common'

import {
  type AVPacket,
  AVPacketFlags,
  errorType,
  NOPTS_VALUE,
  NOPTS_VALUE_BIGINT,
  avRescaleQ,
  avMalloc,
  type AVCodecParameters,
  type AVRational,
  addAVPacketData,
  unrefAVPacket
} from '@libmedia/avutil'

import {
  AV_TIME_BASE,
  AV_TIME_BASE_Q,
  mp3
} from '@libmedia/avutil/internal'

const MP3_HEADER_SIZE = 4

export default class Mp32RawFilter extends AVBSFilter {

  private frameHeader: frameHeader.FrameHeader

  private caches: {
    duration: number
    dts: bigint
    buffer: Uint8Array
    extradata: Uint8Array
    pos: int64
  }[]

  private cache: Uint8Array
  private lastDts: int64
  // no frame has been found where one was due, any byte may start the next
  private searching: boolean

  public init(codecpar: pointer<AVCodecParameters>, timeBase: pointer<AVRational>): number {
    super.init(codecpar, timeBase)

    this.caches = []
    this.searching = false
    this.frameHeader = new frameHeader.FrameHeader()

    return 0
  }

  /**
   * the length in bytes of the frame whose header is at offset, 0 when there is no valid header there
   */
  private parseFrameLength(buffer: Uint8Array, offset: number): number {
    if (buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0) {
      return 0
    }

    frameHeader.parse(
      this.frameHeader,
      (buffer[offset] << 24) | (buffer[offset + 1] << 16) | (buffer[offset + 2] << 8) | buffer[offset + 3]
    )

    // reserved version, layer and sample rate, free and forbidden bitrate
    if (this.frameHeader.version === 1
      || this.frameHeader.layer === 0
      || this.frameHeader.samplingFrequency === 3
      || this.frameHeader.bitrateIndex === 0
      || this.frameHeader.bitrateIndex === 15
    ) {
      return 0
    }

    return frameHeader.getFrameLength(
      this.frameHeader,
      mp3.getSampleRateByVersionIndex(this.frameHeader.version, this.frameHeader.samplingFrequency)
    )
  }

  public sendAVPacket(avpacket: pointer<AVPacket>): number {
    let i = 0

    let hasCache = !!this.cache
    let lastDts = hasCache ? this.lastDts : (avpacket.dts !== NOPTS_VALUE_BIGINT ? avpacket.dts : avpacket.pts)
    let buffer: Uint8Array<ArrayBufferLike> = mapUint8Array(avpacket.data, reinterpret_cast<size>(avpacket.size)).slice()
    let firstGot = false

    if (hasCache) {
      buffer = concatTypeArray(Uint8Array, [this.cache, buffer])
      this.cache = null
    }

    while (i < buffer.length) {

      // the header is cut, wait for the rest of it
      if (i > buffer.length - MP3_HEADER_SIZE) {
        this.cache = buffer.subarray(i)
        this.lastDts = lastDts
        return 0
      }

      let frameLength = this.parseFrameLength(buffer, i)

      // a sync word is only 11 bits: one found by searching is a frame when another follows it
      if (frameLength && this.searching) {
        if (i + frameLength > buffer.length - MP3_HEADER_SIZE) {
          this.cache = buffer.subarray(i)
          this.lastDts = lastDts
          return 0
        }
        if (this.parseFrameLength(buffer, i + frameLength)) {
          // back to the header of this frame
          this.parseFrameLength(buffer, i)
        }
        else {
          frameLength = 0
        }
      }

      if (!frameLength) {
        this.searching = true
        i++
        continue
      }

      this.searching = false

      const item = {
        dts: lastDts,
        buffer: null,
        extradata: null,
        duration: NOPTS_VALUE,
        pos: avpacket.pos
      }

      item.buffer = buffer.subarray(i, i + frameLength)

      if (i + frameLength > buffer.length) {
        this.cache = buffer.subarray(i)
        this.lastDts = lastDts
        return 0
      }

      const duration = avRescaleQ(
        static_cast<int64>(mp3.getFrameSizeByVersionLayer(this.frameHeader.version, this.frameHeader.layer)
          / mp3.getSampleRateByVersionIndex(this.frameHeader.version, this.frameHeader.samplingFrequency)
          * AV_TIME_BASE),
        AV_TIME_BASE_Q,
        this.inTimeBase
      )

      item.duration = Number(duration)

      this.caches.push(item)

      i += frameLength
      lastDts += duration

      if (!firstGot && hasCache) {
        firstGot = true
        lastDts = avpacket.dts || avpacket.pts
      }
    }

    return 0
  }

  public receiveAVPacket(avpacket: pointer<AVPacket>): number {
    if (this.caches.length) {

      unrefAVPacket(avpacket)

      const item = this.caches.shift()

      const data: pointer<uint8> = avMalloc(item.buffer.length)
      memcpyFromUint8Array(data, item.buffer.length, item.buffer)
      addAVPacketData(avpacket, data, item.buffer.length)

      avpacket.dts = avpacket.pts = item.dts
      avpacket.pos = item.pos
      avpacket.duration = static_cast<int64>(item.duration)
      avpacket.flags |= AVPacketFlags.AV_PKT_FLAG_KEY
      return 0
    }
    else {
      return errorType.EOF
    }
  }

  public reset(): number {
    this.cache = null
    this.lastDts = 0n
    this.searching = false
    this.caches.length = 0
    return 0
  }
}
