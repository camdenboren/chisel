// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { Input } from "@/comp/ui/input";

type NumberInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "onChange" | "type"
> & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | string;
};

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step,
  onBlur,
  ...props
}: NumberInputProps) {
  const [text, setText] = React.useState(String(value));

  React.useEffect(() => {
    setText((prev) => {
      if (prev !== "" && Number(prev) === value) return prev;
      return String(value);
    });
  }, [value]);

  function clampValue(n: number): number {
    let next = n;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  }

  return (
    <Input
      {...props}
      type="number"
      min={min}
      max={max}
      step={step}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw === "" || raw === "-" || raw === ".") return;
        const parsed = Number(raw);
        if (Number.isNaN(parsed)) return;
        onChange(clampValue(parsed));
      }}
      onBlur={(e) => {
        if (text === "" || Number.isNaN(Number(text))) {
          setText(String(value));
        } else {
          const next = clampValue(Number(text));
          setText(String(next));
          if (next !== value) onChange(next);
        }
        onBlur?.(e);
      }}
    />
  );
}
