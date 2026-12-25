import { useWarehouseStaff } from '../../data/warehouseStaffStore'

export function ReceiptTable() {
  const receipts = useWarehouseStaff().live?.goodsReceipts ?? []
  return (
    <div className="ws-table-container">
      <table className="ws-table">
        <thead>
          <tr>
            <th>Receipt</th>
            <th>Reference</th>
            <th>Supplier</th>
            <th>Items</th>
            <th>Quantity</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {!receipts.length && (
            <tr>
              <td colSpan={6}>No receipts recorded.</td>
            </tr>
          )}
          {receipts.map((receipt) => (
            <tr key={receipt.ref}>
              <td>{receipt.ref}</td>
              <td>{receipt.linked}</td>
              <td>{receipt.supplier}</td>
              <td>{receipt.items}</td>
              <td>{receipt.qty}</td>
              <td>{receipt.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
