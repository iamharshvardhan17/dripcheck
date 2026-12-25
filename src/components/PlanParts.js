'use client';

import { Check, Minus } from 'lucide-react';
import { money, monthlyPrice } from '@/lib/plans';

/** What a plan includes, with the parts that aren't ready yet clearly marked. */
export function PlanFeatures({ plan, className = '' }) {
  return (
    <ul className={className}>
      {plan.features.map((f) => (
        <li key={f.text} className="flex items-start gap-3 text-sm text-gray-600">
          <Check className="w-4 h-4 text-brand-600 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <span>
            {f.text}{' '}
            {f.soon && <span className="inline-block px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold whitespace-nowrap">Coming soon</span>}
          </span>
        </li>
      ))}
      {plan.without && (
        <li className="flex items-start gap-3 text-sm text-gray-500">
          <Minus className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <span>{plan.without}</span>
        </li>
      )}
    </ul>
  );
}

/** 2 to 5 people on the Family plan. The price stays the same; the share per person goes down. */
export function PeoplePicker({ plan, cycle, people, onChange }) {
  return (
    <div>
      <div role="radiogroup" aria-label="How many people" className="flex flex-wrap items-center gap-1.5">
        {[2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={people === n}
            aria-label={`${n} people`}
            onClick={() => onChange(n)}
            className={`w-10 h-10 flex-shrink-0 rounded-full text-sm font-semibold border transition-colors ${
              people === n ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
            }`}
          >
            {n}
          </button>
        ))}
        <span className="text-sm text-gray-600">people</span>
      </div>
      <p className="mt-2 text-sm text-gray-600" aria-live="polite">
        About {money(Math.round((monthlyPrice(plan, cycle) / people) * 100) / 100)} per person each month
      </p>
    </div>
  );
}
