/*
 * libmedia pgs define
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

import { restrain } from '@libmedia/common'
import type { BufferReader } from '@libmedia/common/io'

export enum PGSSegmentType {
  PALETTE_DEFINITION = 0x14,
  OBJECT_DEFINITION = 0x15,
  PRESENTATION_COMPOSITION = 0x16,
  WINDOW_DEFINITION = 0x17,
  END = 0x80
}

export interface PGSSegment {
  type: PGSSegmentType
}

export class PGSEndSegment implements PGSSegment {
  type: PGSSegmentType = PGSSegmentType.END
}

export class PGSObjectDefinitionSegment implements PGSSegment {
  type: PGSSegmentType = PGSSegmentType.OBJECT_DEFINITION
  id: number = 0
  versionNumber: number = 0
  lastInSequenceFlag: number = 0
  width: number = 0
  height: number = 0
  dataLength: number = 0
  data?: Uint8Array

  public isFirstInSequence(): boolean {
    return (this.lastInSequenceFlag & 0x80) != 0
  }

  public isLastInSequence(): boolean {
    return (this.lastInSequenceFlag & 0x40) != 0
  }

  public read(reader: BufferReader, length: number): void {
    this.id = reader.readUint16()
    this.versionNumber = reader.readUint8()
    this.lastInSequenceFlag = reader.readUint8()

    if (this.isFirstInSequence()) {
      this.dataLength = reader.readUint24()
      this.width = reader.readUint16()
      this.height = reader.readUint16()
      this.data = reader.readBuffer(length - 11)
    }
    else {
      this.data = reader.readBuffer(length - 4)
    }
  }
}

export class PGSPaletteDefinitionSegment implements PGSSegment {
  type: PGSSegmentType = PGSSegmentType.PALETTE_DEFINITION
  id: number = 0
  versionNumber: number = 0
  rgba: number[] = []

  public read(reader: BufferReader, length: number): void {
    this.id = reader.readUint8()
    this.versionNumber = reader.readUint8()

    const count = (length - 2) / 5

    const data32 = new Uint32Array(1)
    const data8 = new Uint8Array(data32.buffer)

    this.rgba = []
    for (let i = 0; i < count; i++) {
      const id = reader.readUint8()

      const y = reader.readUint8()
      const cr = reader.readUint8() - 128
      const cb = reader.readUint8() - 128
      const a = reader.readUint8()

      // Convert to rgba
      const r = restrain(Math.round(y + 1.40200 * cr), 0, 255)
      const g = restrain(Math.round(y - 0.34414 * cb - 0.71414 * cr), 0, 255)
      const b = restrain(Math.round(y + 1.77200 * cb), 0, 255)

      data8[0] = r
      data8[1] = g
      data8[2] = b
      data8[3] = a
      this.rgba[id] = data32[0]
    }
  }
}

export class PGSCompositionObject {
  id: number = 0
  windowId: number = 0
  croppedFlag: number = 0
  horizontalPosition: number = 0
  verticalPosition: number = 0
  croppingHorizontalPosition: number = 0
  croppingVerticalPosition: number = 0
  croppingWidth: number = 0
  croppingHeight: number = 0
  public hasCropping(): boolean {
    return (this.croppedFlag & 0x80) != 0
  }
}

export enum PGSCompositionState {
  NORMAL = 0,
  ACQUISITION_POINT = 0x40,
  EPOCH_START = 0x80
}

export class PGSPresentationCompositionSegment implements PGSSegment {
  type: PGSSegmentType = PGSSegmentType.PRESENTATION_COMPOSITION
  width: number = 0
  height: number = 0
  frameRate: number = 0
  compositionNumber: number = 0
  compositionState: PGSCompositionState = 0
  paletteUpdateFlag: number = 0
  paletteId: number = 0
  compositionObjects: PGSCompositionObject[] = []

  public read(reader: BufferReader, length: number): void {
    this.width = reader.readUint16()
    this.height = reader.readUint16()
    this.frameRate = reader.readUint8()
    this.compositionNumber = reader.readUint16()
    this.compositionState = reader.readUint8()
    this.paletteUpdateFlag = reader.readUint8()
    this.paletteId = reader.readUint8()

    const count = reader.readUint8()
    this.compositionObjects = []
    for (let i = 0; i < count; i++) {
      const compositionObject = new PGSCompositionObject()
      compositionObject.id = reader.readUint16()
      compositionObject.windowId = reader.readUint8()
      compositionObject.croppedFlag = reader.readUint8()
      compositionObject.horizontalPosition = reader.readUint16()
      compositionObject.verticalPosition = reader.readUint16()
      if (compositionObject.hasCropping()) {
        compositionObject.croppingHorizontalPosition = reader.readUint16()
        compositionObject.croppingVerticalPosition = reader.readUint16()
        compositionObject.croppingWidth = reader.readUint16()
        compositionObject.croppingHeight = reader.readUint16()
      }

      this.compositionObjects.push(compositionObject)
    }
  }
}

export class PGSWindowDefinition {
  id: number = 0
  horizontalPosition: number = 0
  verticalPosition: number = 0
  width: number = 0
  height: number = 0
}

export class PGSWindowDefinitionSegment implements PGSSegment {
  type: PGSSegmentType = PGSSegmentType.WINDOW_DEFINITION
  windows: PGSWindowDefinition[] = []

  public read(reader: BufferReader, length: number): void {
    const count = reader.readUint8()
    this.windows = []
    for (let i = 0; i < count; i++) {
      const window = new PGSWindowDefinition()
      window.id = reader.readUint8()
      window.horizontalPosition = reader.readUint16()
      window.verticalPosition = reader.readUint16()
      window.width = reader.readUint16()
      window.height = reader.readUint16()
      this.windows.push(window)
    }
  }
}


export class PGSDisplaySet {
  presentationComposition?: PGSPresentationCompositionSegment
  paletteDefinitions: PGSPaletteDefinitionSegment[] = []
  objectDefinitions: PGSObjectDefinitionSegment[] = []
  windowDefinitions: PGSWindowDefinitionSegment[] = []
}
