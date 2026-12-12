/*
 * libmedia parse SDT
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

import { BufferReader } from '@libmedia/common/io'
import type { TSSliceQueue } from '../struct'
import type { MpegtsContext } from '../type'
import { logger, concatTypeArray } from '@libmedia/common'
import { TSTid } from '../mpegts'
import type { AVIFormatContext } from '../../../AVFormatContext'

export default function parseSDT(formatContext: AVIFormatContext, queue: TSSliceQueue, mpegtsContext: MpegtsContext) {

  let byte = 0

  const bufferReader = new BufferReader(concatTypeArray(Uint8Array, queue.slices), true)

  const tableId = bufferReader.readUint8()
  if (tableId !== TSTid.SDT && tableId !== TSTid.OSDT) {
    logger.error(`parseSDT: table_id ${tableId} is not corresponded to SDT!`)
  }

  const sectionLength = bufferReader.readUint16() & 0x0fff

  const transportStreamId = bufferReader.readUint16()

  byte = bufferReader.readUint8()

  const versionNumber = (byte >> 1) & 0x1f
  const currentNextIndicator = byte & 0x01
  const sectionNumber = bufferReader.readUint8()
  const lastSectionNumber = bufferReader.readUint8()
  const originalNetworkId = bufferReader.readUint16()
  // reserved_future_use
  bufferReader.readUint8()

  const endPos = bufferReader.getPos() + static_cast<uint64>(sectionLength - 8 - 4)

  while (bufferReader.getPos() < endPos) {
    const serviceId = bufferReader.readUint16()
    bufferReader.readUint8()
    const descriptorsLength = bufferReader.readUint16() & 0xfff
    const descriptorsPos = bufferReader.getPos() + static_cast<uint64>(descriptorsLength)
    if (descriptorsPos > endPos) {
      break
    }
    while (bufferReader.getPos() < descriptorsPos) {
      const tag = bufferReader.readUint8()
      const len = bufferReader.readUint8()
      const end = bufferReader.getPos() + static_cast<uint64>(len)
      if (end > descriptorsPos) {
        break
      }
      switch (tag) {
        case 0x48: {
          const serviceType = bufferReader.readUint8()
          const providerName = bufferReader.readString(bufferReader.readUint8())
          const name = bufferReader.readString(bufferReader.readUint8())
          if (name) {
            const program = formatContext.createProgram(serviceId)
            program.metadata['service_name'] = name
            program.metadata['service_provider'] = providerName
          }
          break
        }
      }
    }
  }
}
