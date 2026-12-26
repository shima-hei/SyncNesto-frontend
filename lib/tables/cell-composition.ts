import type { KeyboardEvent } from "react";

/** IMEにキーを渡す間は、セルの確定・改行やTabによるblur保存を開始しない。 */
export function guardCellComposition(
  event: KeyboardEvent<HTMLElement>,
  composing = false,
) {
  if (
    !composing &&
    !event.nativeEvent.isComposing &&
    event.nativeEvent.keyCode !== 229
  )
    return false;

  if (event.key === "Enter" || event.key === "Tab") event.preventDefault();
  event.stopPropagation();
  return true;
}
