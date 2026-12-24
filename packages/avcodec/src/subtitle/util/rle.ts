/*
 * libmedia rle decode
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

/**
 * Decodes the run length encoded image.
 * @param reader The run length encoded binary data reader.
 * @param source The source maps the index value to the raw output pixel data.
 * @param target The pixel data is written to the output.
 * @return Returns the number of decoded pixels.
 */
export function decode(
  reader: BufferReader | Uint8Array,
  source: ArrayLike<number>,
  target: number[] | Uint8Array | Uint8ClampedArray | Uint16Array | Uint32Array
) {
  if (reader instanceof Uint8Array) {
    reader = new BufferReader(reader)
  }
  let idx = 0
  while (reader.remainingSize()) {
    const byte1 = reader.readUint8()
    // Raw byte
    if (byte1 != 0x00) {
      target[idx++] = source[byte1]
      continue
    }

    const byte2 = reader.readUint8()
    // End of line
    if (byte2 == 0x00) {
      continue
    }

    const bit8 = (byte2 & 0b10000000) != 0
    const bit7 = (byte2 & 0b01000000) != 0
    let num = byte2 & 0b00111111
    if (bit7) {
      num = (num << 8) + reader.readUint8()
    }
    const value = bit8 ? reader.readUint8() : 0x00
    for (let i = 0; i < num; i++) {
      target[idx++] = source[value]
    }
  }

  return idx
}
