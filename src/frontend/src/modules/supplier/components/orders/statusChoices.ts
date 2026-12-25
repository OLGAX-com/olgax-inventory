export type OrderResponse = 'Accepted' | 'Needs clarification' | 'On hold' | 'Unable to fulfil'

export const statusChoices: { status: OrderResponse; helper: string }[] = [
  { status: 'Accepted', helper: 'Confirm all requested goods are available.' },
  { status: 'Needs clarification', helper: 'Ask Purchasing Manager about quantity or terms.' },
  { status: 'On hold', helper: 'Temporarily pause supplier processing.' },
  { status: 'Unable to fulfil', helper: 'Report unavailable stock or supply issue.' },
]
