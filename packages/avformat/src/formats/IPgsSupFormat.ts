/*
 * libmedia pgs decoder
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

import type { AVIFormatContext } from '../AVFormatContext'
import IFormat from './IFormat'

import { memcpyFromUint8Array } from '@libmedia/cheap'

import {
  AVFormat,
  AVMediaType,
  AVCodecID,
  type AVPacket,
  type AVStream,
  avMalloc,
  addAVPacketData,
  errorType,
  NOPTS_VALUE_BIGINT,
  AVSeekFlags,
  avRescaleQ,
  AVPacketFlags
} from '@libmedia/avutil'

import {
  logger,
  concatTypeArray,
  array
} from '@libmedia/common'

import { AV_MILLI_TIME_BASE_Q, UINT32_MAX } from '@libmedia/avutil/internal'
import seekInBytes from '../function/seekInBytes'
import { IOError } from '@libmedia/common/io'

const HALF_UINT32 = UINT32_MAX >>> 1

export default class IPgsSupFormat extends IFormat {

  public type: AVFormat = AVFormat.PGSSUP

  public counter: uint32

  public lastPts: uint32

  constructor() {
    super()
  }

  public init(formatContext: AVIFormatContext): void {
    this.counter = 0
    this.lastPts = 0
    formatContext.ioReader.setEndian(true)
  }

  public async readHeader(formatContext: AVIFormatContext): Promise<number> {
    const stream = formatContext.createStream()
    stream.codecpar.codecId = AVCodecID.AV_CODEC_ID_HDMV_PGS_SUBTITLE
    stream.codecpar.codecType = AVMediaType.AVMEDIA_TYPE_SUBTITLE
    stream.timeBase.den = 90000
    stream.timeBase.num = 1
    const magic = await formatContext.ioReader.peekString(2)
    if (magic !== 'PG') {
      logger.error('not a pgs file')
      return errorType.DATA_INVALID
    }
    return 0
  }

  private async readSegment(formatContext: AVIFormatContext) {
    const pos = formatContext.ioReader.getPos()
    await formatContext.ioReader.skip(2)
    const pts = await formatContext.ioReader.readUint32()
    const dts = await formatContext.ioReader.readUint32()
    const bytes = await formatContext.ioReader.peekUint24()
    const length = bytes & 0xFFFF
    const type = (bytes >>> 16) & 0xFF
    if (Math.abs(dts - this.lastPts) > HALF_UINT32) {
      this.counter++
    }
    this.lastPts = dts
    let key = false
    if (type === 0x16) {
      const buffer = await formatContext.ioReader.peekBuffer(11)
      // ACQUISITION_POINT 或者 EPOCH_START
      if (buffer[10] === 0x40
        || buffer[10] === 0x80
      ) {
        key = true
      }
    }
    return {
      pos,
      pts,
      dts,
      type,
      key,
      buffer: await formatContext.ioReader.readBuffer(length + 3)
    }
  }

  public async readAVPacket(formatContext: AVIFormatContext, avpacket: pointer<AVPacket>): Promise<number> {

    const buffers: Uint8Array[] = []

    let pts: int64 = NOPTS_VALUE_BIGINT
    let dts: int64 = NOPTS_VALUE_BIGINT
    let pos: int64 = NOPTS_VALUE_BIGINT
    let key = false

    while (true) {
      const segment = await this.readSegment(formatContext)
      if (!buffers.length) {
        pts = static_cast<uint64>(segment.pts as uint32) + static_cast<uint64>(this.counter) * static_cast<uint64>(UINT32_MAX)
        dts = static_cast<uint64>(segment.dts as uint32) + static_cast<uint64>(this.counter) * static_cast<uint64>(UINT32_MAX)

        // dts 可能没有，一直是 0
        if (dts <= 0 && pts > 0) {
          dts = pts
        }
      }
      buffers.push(segment.buffer)
      if (pos === NOPTS_VALUE_BIGINT) {
        pos = segment.pos
      }
      if (segment.key) {
        key = segment.key
      }
      // END
      if (segment.type === 0x80) {
        break
      }
    }

    const stream = formatContext.streams.find((stream) => {
      return stream.codecpar.codecType === AVMediaType.AVMEDIA_TYPE_SUBTITLE
    })

    avpacket.streamIndex = stream.index
    avpacket.timeBase.den = stream.timeBase.den
    avpacket.timeBase.num = stream.timeBase.num
    avpacket.duration = 0n
    if (key) {
      avpacket.flags |= AVPacketFlags.AV_PKT_FLAG_KEY
    }

    avpacket.dts = dts
    avpacket.pts = pts
    avpacket.pos = pos

    const buffer = concatTypeArray(Uint8Array, buffers)
    const data: pointer<uint8> = avMalloc(buffer.length)
    memcpyFromUint8Array(data, buffer.length, buffer)
    addAVPacketData(avpacket, data, buffer.length)

    return 0
  }

  private async syncTSPacket(formatContext: AVIFormatContext, syncDisplaySet: boolean = true) {
    let pos: int64 = NOPTS_VALUE_BIGINT

    const analyzeCount = 5
    let count = 0

    while (true) {
      try {
        const magic = await formatContext.ioReader.readString(2)
        if (magic === 'PG') {
          pos = formatContext.ioReader.getPos() - 2n
          count = 1
          let now = formatContext.ioReader.getPos()
          while (count <= analyzeCount) {
            await formatContext.ioReader.skip(9)
            const len = await formatContext.ioReader.readUint16()
            await formatContext.ioReader.skip(len)

            const magic = await formatContext.ioReader.readString(2)
            if (magic === 'PG') {
              count++
            }
            else {
              break
            }
          }
          if (count < analyzeCount) {
            pos = NOPTS_VALUE_BIGINT
            await formatContext.ioReader.seek(now)
            continue
          }
          else {
            break
          }
        }
      }
      catch (error) {
        if (formatContext.ioReader.error !== IOError.END || count === 0) {
          pos = NOPTS_VALUE_BIGINT
        }
        break
      }
    }

    if (pos !== NOPTS_VALUE_BIGINT) {
      await formatContext.ioReader.seek(pos)
      if (syncDisplaySet) {
        while (true) {
          const segment = await this.readSegment(formatContext)
          // 移动到下一个 DisplaySet 的开始
          if (segment.type === 0x16) {
            await formatContext.ioReader.seek(segment.pos)
            break
          }
        }
      }
    }
  }

  public async seek(formatContext: AVIFormatContext, stream: AVStream, timestamp: int64, flags: int32): Promise<int64> {

    let now = formatContext.ioReader.getPos()

    if (flags & AVSeekFlags.BYTE) {

      const size = await formatContext.ioReader.fileSize()

      if (size <= 0n) {
        return static_cast<int64>(errorType.FORMAT_NOT_SUPPORT)
      }

      if (timestamp < 0n) {
        timestamp = 0n
      }
      else if (timestamp > size) {
        timestamp = size
      }
      await formatContext.ioReader.seek(timestamp)

      if (!(flags & AVSeekFlags.ANY)) {
        await this.syncTSPacket(formatContext)
      }

      return now
    }
    else {
      if (stream && stream.sampleIndexes.length) {
        let index = array.binarySearch(stream.sampleIndexes, (item) => {
          if (item.pts > timestamp) {
            return -1
          }
          return 1
        })
        if (index > 0 && avRescaleQ(timestamp - stream.sampleIndexes[index - 1].pts, stream.timeBase, AV_MILLI_TIME_BASE_Q) < 10000n) {
          logger.debug(`seek in sampleIndexes, found index: ${index}, pts: ${stream.sampleIndexes[index - 1].pts}, pos: ${stream.sampleIndexes[index - 1].pos}`)
          await formatContext.ioReader.seek(stream.sampleIndexes[index - 1].pos)
          return now
        }
      }

      logger.debug('not found any keyframe index, try to seek in bytes')
      let ret = await seekInBytes(
        formatContext,
        stream,
        timestamp,
        0n,
        this.readAVPacket.bind(this),
        this.syncTSPacket.bind(this)
      )
      return ret
    }
  }

  public getAnalyzeStreamsCount(): number {
    return 1
  }
}
