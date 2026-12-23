export function anyKey(keys: ReadonlySet<string>, codes: readonly string[]): boolean {
  return codes.some((code) => keys.has(code))
}

/** What is printed on the key of a `KeyboardEvent.code`: "X" for `KeyX`. */
export function keyLabel(code: string): string {
  return code.replace(/^(Key|Digit)(?=.$)/, '')
}
