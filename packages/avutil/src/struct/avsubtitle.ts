/*
 * libmedia AVSubtitle defined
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

import type { AVRational } from './rational'

export const enum AVSubtitleType {
  SUBTITLE_NONE,
  /**
   * A bitmap, pict will be set
   */
  SUBTITLE_BITMAP,
  /**
   * Plain text, the text field must be set by the decoder and is
   * authoritative. ass and pict fields may contain approximations.
   */
  SUBTITLE_TEXT,

  /**
   * Formatted webvtt, the ass field must be set by the decoder and is
   * authoritative. pict and text fields may contain approximations.
   */
  SUBTITLE_WEBVTT,
  /**
   * Formatted text, the ass field must be set by the decoder and is
   * authoritative. pict and text fields may contain approximations.
   */
  SUBTITLE_ASS
}

export interface AVSubtitleRect {
  /**
   * 字幕 flags
   */
  flags: int32
  /**
   * 字幕类型
   */
  type: AVSubtitleType
  /**
   * 文本字幕内容
   */
  text?: string
  /**
   * 位图字幕
   */
  /**
   * 字幕在字幕画布上的 x 偏移
   */
  x?: int32
  /**
   * 字幕在字幕画布上的 y 偏移
   */
  y?: int32
  /**
   * 字幕 image 的裁剪 x
   */
  cropX?: int32
  /**
   * 字幕 image 的裁剪 y
   */
  cropY?: int32
  /**
   * 字幕 image 的裁剪 width
   */
  cropWidth?: int32
  /**
   * 字幕 image 的裁剪 height
   */
  cropHeight?: int32
  /**
   * 字幕位图数据
   */
  image?: ImageData
}

export interface AVSubtitle {
  /**
   * 字幕显示时间戳
   */
  pts: int64
  /**
   * 字幕时长
   */
  duration: int64
  /**
   * 字幕时间基
   */
  timeBase: AVRational
  /**
   * 字幕框
   */
  rects: AVSubtitleRect[]
  /**
   * 字幕画布宽度
   */
  width?: int32
  /**
   * 字幕画布高度
   */
  height?: int32
}
