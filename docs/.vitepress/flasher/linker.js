// SPDX-License-Identifier: GPL-3.0-only
// ld.lld, compiled to WebAssembly by YoWASP, in a worker: 74 MB to download the first time, about 22 MB compressed.
import { withBase } from 'vitepress'

export class Linker {
  #worker = null
  #pending = new Map()
  #nextId = 0
  #loaded = null
  onProgress = null

  #call(message, transfer = []) {
    if (!this.#worker) {
      this.#worker = new Worker(new URL('./linker.worker.js', import.meta.url), { type: 'module' })
      this.#worker.onmessage = ({ data }) => {
        if (data.type === 'progress') return this.onProgress?.(data.done, data.total)
        const pending = this.#pending.get(data.id)
        this.#pending.delete(data.id)
        if (data.type === 'error') pending.reject(new Error(data.message))
        else pending.resolve(data.image)
      }
    }
    const id = this.#nextId++
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject })
      this.#worker.postMessage({ ...message, id }, transfer)
    })
  }

  load() {
    this.#loaded ??= this.#call({ type: 'load', eadkUrl: new URL(withBase('/flasher/eadk.a'), location.href).href })
      .catch((error) => {
        this.#loaded = null
        throw error
      })
    return this.#loaded
  }

  async link({ nwa, data, address }) {
    await this.load()
    return this.#call({ type: 'link', nwa, data, address })
  }
}
