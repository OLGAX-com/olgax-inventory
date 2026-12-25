export function SupplyWorkflow({ live }: { live: boolean }) {
  return (
    <section className="spo-card spo-workflow">
      <div className="spo-card-heading">
        <div>
          <h2>Supply Workflow</h2>
          <p>All supplier goods go to the warehouse only.</p>
        </div>
      </div>
      <div className="spo-steps">
        {[
          {
            n: '01',
            title: 'Purchasing Manager issues PO',
            desc: 'Requested items, quantity and due date',
            tone: 'blue',
          },
          {
            n: '02',
            title: 'Supplier confirms & dispatches',
            desc: 'Delivery note and tracking prepared',
            tone: 'teal',
          },
          {
            n: '03',
            title: live ? 'Warehouse receives' : 'Central Warehouse receives',
            desc: 'Goods received and quality-checked',
            tone: 'green',
          },
          {
            n: '04',
            title: 'Returns raised if needed',
            desc: 'Damage / expired products sent back',
            tone: 'red',
          },
        ].map((step, i) => (
          <div className="spo-step" key={step.n}>
            <span className={`spo-step-num spo-${step.tone}`}>{step.n}</span>
            {i < 3 && <span className="spo-step-line" />}
            <div>
              <strong>{step.title}</strong>
              <small>{step.desc}</small>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
