// SPDX-License-Identifier: GPL-3.0-only
import { runLLVM } from '@yowasp/clang'
import { linkApp } from './lcnwa.js'

let eadk = null

const fetchProgress = ({ totalLength, doneLength }) => postMessage({ type: 'progress', done: doneLength, total: totalLength })

onmessage = async ({ data: message }) => {
  try {
    if (message.type === 'load') {
      if (!eadk) {
        const response = await fetch(message.eadkUrl)
        if (!response.ok) throw new Error(`could not fetch the EADK runtime (${response.status})`)
        eadk = new Uint8Array(await response.arrayBuffer())
      }
      await runLLVM(null, {}, { fetchProgress })
      postMessage({ type: 'result', id: message.id })
    } else if (message.type === 'link') {
      const image = await linkApp(runLLVM, { nwa: message.nwa, data: message.data, eadk, address: message.address })
      postMessage({ type: 'result', id: message.id, image }, [image.buffer])
    }
  } catch (error) {
    postMessage({ type: 'error', id: message.id, message: error.message })
  }
}
