/*
 * libmedia webvtt decode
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

import type {
  AVSubtitleRect } from '@libmedia/avutil'
import {
  type AVPacket,
  type AVSubtitle,
  AVSubtitleType,
  errorType
} from '@libmedia/avutil'
import Decoder from './Decoder'
import { BufferReader } from '@libmedia/common/io'
import { mapUint8Array } from '@libmedia/cheap'
import type { PGSCompositionObject, PGSWindowDefinition } from './pgs/pgs'
import { PGSCompositionState, PGSDisplaySet, PGSObjectDefinitionSegment, PGSPaletteDefinitionSegment,
  PGSPresentationCompositionSegment, PGSSegmentType, PGSWindowDefinitionSegment
} from './pgs/pgs'
import { concatTypeArray } from '@libmedia/common'
import * as rle from '../util/rle'

class PgsStatusManager {
  objects = new Map<number, {
    width: number
    height: number
    data: Uint8Array
  }>()
  palettes = new Map<number, number[]>()
  windows = new Map<number, PGSWindowDefinition>()

  public resetEpoch() {
    this.objects.clear()
    this.palettes.clear()
    this.windows.clear()
  }
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function intersectRect(a: Rect, b: Rect): Rect | null {
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(
    a.x + a.width,
    b.x + b.width
  )
  const bottom = Math.min(
    a.y + a.height,
    b.y + b.height
  )

  if (right <= left || bottom <= top) {
    return null
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top
  }
}

function getFinalCropping(
  object: Rect,
  window: Rect,
  cropping: Rect
): Rect | null {
  // 将 Window 转换到 Object 坐标系
  const localWindow: Rect = {
    x: window.x - object.x,
    y: window.y - object.y,
    width: window.width,
    height: window.height
  }

  // 与原始 Cropping 求交集
  return intersectRect(cropping, localWindow)
}

export default class PgsDecoder extends Decoder {

  private manager: PgsStatusManager

  private currentDisplaySet: PGSDisplaySet | null = null

  private currentSubtitle: AVSubtitle | null = null
  private cacheSubtitle: AVSubtitle[] = []

  private currentCompositionObject: PGSCompositionObject[] | null = null

  constructor() {
    super()
    this.manager = new PgsStatusManager()
  }

  private perseDisplaySet(avpacket: pointer<AVPacket>) {
    const reader = new BufferReader(mapUint8Array(avpacket.data, reinterpret_cast<size>(avpacket.size)))
    const displaySet = new PGSDisplaySet()

    this.currentDisplaySet = null

    while (reader.remainingSize() > 3) {
      const type = reader.readUint8()
      const size = reader.readUint16()

      if (reader.remainingSize() < size) {
        break
      }

      switch (type) {
        case PGSSegmentType.WINDOW_DEFINITION: {
          const wds = new PGSWindowDefinitionSegment()
          wds.read(reader, size)
          displaySet.windowDefinitions.push(wds)
          break
        }
        case PGSSegmentType.PALETTE_DEFINITION: {
          const pds = new PGSPaletteDefinitionSegment()
          pds.read(reader, size)
          displaySet.paletteDefinitions.push(pds)
          break
        }
        case PGSSegmentType.PRESENTATION_COMPOSITION: {
          const pcs = new PGSPresentationCompositionSegment()
          pcs.read(reader, size)
          displaySet.presentationComposition = pcs
          break
        }
        case PGSSegmentType.OBJECT_DEFINITION: {
          const ods = new PGSObjectDefinitionSegment()
          ods.read(reader, size)
          displaySet.objectDefinitions.push(ods)
          break
        }
        case PGSSegmentType.END: {
          this.currentDisplaySet = displaySet
          return 0
        }
        default:
          return errorType.DATA_INVALID
      }
    }
    this.currentDisplaySet = displaySet
    return 0
  }

  public sendAVPacket(avpacket: pointer<AVPacket>): int32 {
    let ret = this.perseDisplaySet(avpacket)
    if (ret) {
      return ret
    }
    if (!this.currentDisplaySet?.presentationComposition) {
      return errorType.DATA_INVALID
    }
    if (this.currentDisplaySet.presentationComposition.compositionState === PGSCompositionState.EPOCH_START) {
      this.manager.resetEpoch()
    }
    if (this.currentDisplaySet.windowDefinitions.length) {
      this.currentDisplaySet.windowDefinitions.forEach((d) => {
        if (d.windows.length) {
          d.windows.forEach((w) => {
            this.manager.windows.set(w.id, w)
          })
        }
      })
    }
    if (this.currentDisplaySet.paletteDefinitions.length) {
      this.currentDisplaySet.paletteDefinitions.forEach((p) => {
        this.manager.palettes.set(p.id, p.rgba)
      })
    }
    if (this.currentDisplaySet.objectDefinitions.length) {
      let width: number | undefined
      let height: number | undefined
      let id: number | undefined
      let data: Uint8Array[] = []
      this.currentDisplaySet.objectDefinitions.forEach((d) => {
        if (d.isFirstInSequence()) {
          if (data.length) {
            this.manager.objects.set(id!, {
              width: width!,
              height: height!,
              data: concatTypeArray(Uint8Array, data)
            })
          }
          id = d.id
          width = d.width
          height = d.height
          data = []
        }
        if (d.data) {
          data.push(d.data)
        }
      })
      if (data.length) {
        this.manager.objects.set(id!, {
          width: width!,
          height: height!,
          data: concatTypeArray(Uint8Array, data)
        })
      }
    }
    if (this.currentSubtitle) {
      this.currentSubtitle.duration = avpacket.pts - this.currentSubtitle.pts
      this.cacheSubtitle.push(this.currentSubtitle)
      this.currentSubtitle = null
    }

    let compositionObjects = this.currentDisplaySet.presentationComposition.compositionObjects
    if (this.currentDisplaySet.presentationComposition.paletteUpdateFlag
      && !compositionObjects.length
      && this.currentCompositionObject
    ) {
      compositionObjects = this.currentCompositionObject
    }
    const palette = this.manager.palettes.get(this.currentDisplaySet.presentationComposition.paletteId)
    if (compositionObjects.length && palette) {
      this.currentSubtitle = {
        pts: avpacket.pts,
        duration: 0n,
        rects: [],
        timeBase: {
          den: avpacket.timeBase.den,
          num: avpacket.timeBase.num
        },
        width: this.currentDisplaySet.presentationComposition.width,
        height: this.currentDisplaySet.presentationComposition.height
      }

      compositionObjects.forEach((compositionObject) => {
        const object = this.manager.objects.get(compositionObject.id)
        const window = this.manager.windows.get(compositionObject.windowId)
        if (object && window) {
          const imageData = new Uint8ClampedArray(object.width * object.height * 4)
          rle.decode(object.data, palette, new Uint32Array(imageData.buffer))
          const rect: AVSubtitleRect = {
            flags: 0,
            type: AVSubtitleType.SUBTITLE_BITMAP,
            x: compositionObject.horizontalPosition,
            y: compositionObject.verticalPosition,
            cropX: 0,
            cropY: 0,
            cropWidth: object.width,
            cropHeight: object.height,
            image: new ImageData(imageData, object.width, object.height)
          }
          if (compositionObject.hasCropping()) {
            rect.cropX = compositionObject.croppingHorizontalPosition
            rect.cropY = compositionObject.croppingVerticalPosition
            rect.cropWidth = compositionObject.croppingWidth
            rect.cropHeight = compositionObject.croppingHeight
          }
          const realCrop = getFinalCropping(
            {
              x: rect.x!,
              y: rect.y!,
              width: object.width,
              height: object.height
            },
            {
              x: window.horizontalPosition,
              y: window.verticalPosition,
              width: window.width,
              height: window.height
            },
            {
              x: rect.cropX!,
              y: rect.cropY!,
              width: rect.cropWidth!,
              height: rect.cropHeight!
            }
          )
          if (realCrop) {
            rect.cropX = realCrop.x,
            rect.cropY = realCrop.y,
            rect.cropWidth = realCrop.width
            rect.cropHeight = realCrop.height
            if (window.horizontalPosition > rect.x!) {
              rect.x = window.horizontalPosition
            }
            if (window.verticalPosition > rect.y!) {
              rect.y = window.verticalPosition
            }
            this.currentSubtitle!.rects.push(rect)
          }
        }
      })

      if (avpacket.duration > 0) {
        this.currentSubtitle.duration = avpacket.duration
        this.cacheSubtitle.push(this.currentSubtitle)
        this.currentSubtitle = null
      }
    }

    return 0
  }

  public receiveAVFrame(sub: AVSubtitle): int32 {
    if (this.cacheSubtitle.length) {
      const s = this.cacheSubtitle.shift()!
      sub.duration = s.duration
      sub.pts = s.pts
      sub.timeBase.den = s.timeBase.den
      sub.timeBase.num = s.timeBase.num
      sub.rects = s.rects
      sub.width = s.width
      sub.height = s.height
      return 1
    }
    return 0
  }

  public flush(): int32 {
    if (this.currentSubtitle) {
      this.currentSubtitle.duration = static_cast<int64>(Number.MAX_SAFE_INTEGER)
      this.cacheSubtitle.push(this.currentSubtitle)
      this.currentSubtitle = null
    }
    return 0
  }
}
