/** Position and width of each bar in the picture. */
const bars = [
  [6, 5],
  [14, 2],
  [20, 6],
  [30, 3],
  [37, 2],
  [43, 7],
  [54, 3],
  [61, 5],
  [70, 2],
  [76, 4],
  [85, 7],
  [96, 2],
  [102, 5],
  [111, 3],
  [118, 6],
  [128, 2],
  [134, 4],
  [142, 7],
  [153, 3],
  [160, 2],
  [166, 6],
]

export function BarcodeIcon() {
  return (
    <svg className="ws-barcode-svg" viewBox="0 0 180 68" width="172" height="66" aria-hidden="true">
      {bars.map(([x, width]) => (
        <rect key={x} x={x} y="4" width={width} height="60" rx="1" fill="currentColor" />
      ))}
    </svg>
  )
}
