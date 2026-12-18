// SPDX-License-Identifier: GPL-3.0-only
// The browser side of LibreCalc's tools/lcpy.py, for the Python app's `LCPY` protocol
// (apps/python/src/transfer.rs).
export const PYTHON = {
  magic: 'LCPY',
  notListening: "is the Python app's script list or shell shown?",
  statuses: { 1: 'bad request', 2: 'invalid script name', 3: 'no such script', 4: 'storage is full', 5: 'script is too large' },
}

export function scriptName(fileName) {
  const name = fileName.split(/[\\/]/).pop()
  return name.endsWith('.py') ? name : name + '.py'
}

export async function listScripts(calculator) {
  const names = new TextDecoder().decode(await calculator.request(PYTHON, 'L'))
  return names.split('\n').filter(Boolean)
}

export const pushScript = (calculator, name, source) => calculator.request(PYTHON, 'P', { name: scriptName(name), data: source, size: 0 })
export const pullScript = (calculator, name) => calculator.request(PYTHON, 'G', { name: scriptName(name) })
export const deleteScript = (calculator, name) => calculator.request(PYTHON, 'D', { name: scriptName(name), size: 0 })
export const runScript = (calculator, name) => calculator.request(PYTHON, 'R', { name: scriptName(name), size: 0 })
