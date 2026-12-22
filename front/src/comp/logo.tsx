// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="chisel logo"
    >
      <rect width="64" height="64" rx="14" fill="#09090b" />
      <g
        transform="translate(32 32) rotate(-45)"
        stroke="#09090b"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <rect
          x="10.5"
          y="-4.2"
          width="14"
          height="8.4"
          rx="4.2"
          fill="#fafafa"
        />
        <rect x="7" y="-4" width="4.5" height="8" rx="1" fill="#fafafa" />
        <path
          d="M8 -2.4 L-12 -2.4 L-22 -4.2 L-26 -2 L-26 2 L-22 4.2 L-12 2.4 L8 2.4 Z"
          fill="#fafafa"
        />
      </g>
      <g
        transform="translate(32 32) rotate(45)"
        stroke="#09090b"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <rect
          x="-16"
          y="-2.3"
          width="43"
          height="4.6"
          rx="2.3"
          fill="#fafafa"
        />
        <path
          d="M-13 -5.2 L-20 -5.2 C-19.2 -10.4 -15 -14.4 -8 -15.6 C-11.2 -12.4 -12.6 -9.4 -12 -5.8 L-12 5.2 L-13.5 5.2 L-13.5 10.2 C-13.5 11 -14 11.4 -14.8 11.4 L-21.2 11.4 C-22 11.4 -22.5 11 -22.5 10.2 L-22.5 4.2 L-23 4.2 L-23 -2.2 C-23 -4.2 -22 -5.2 -20 -5.2 Z"
          fill="#fafafa"
        />
      </g>
    </svg>
  );
}
