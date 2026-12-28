import { FetchIOLoader } from '@libmedia/avnetwork'
import { IOFlags } from '@libmedia/avutil'
import { IOReader } from '@libmedia/common/io'

export default async function getFileReader(url: string) {
  const ioReader = new IOReader()
  const fetchLoader = new FetchIOLoader()

  await fetchLoader.open({ url })

  ioReader.onFlush = (buffer) => {
    return fetchLoader.read(buffer)
  }
  ioReader.onSeek = (pos) => {
    return fetchLoader.seek(pos)
  }

  ioReader.onSize = async () => {
    return fetchLoader.size()
  }
  ioReader.flags |= IOFlags.SEEKABLE

  return {
    ioReader,
    closeIOReader: () => {
      fetchLoader.stop()
    }
  }
}
