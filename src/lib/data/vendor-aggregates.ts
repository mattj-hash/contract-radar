export type VendorAggregate = {
  totalContracts: number;
  totalCurrentAmount: number;
  expiringContracts: number;
  highScoreOpportunities: number;
  subvendorCount: number;
};

export type VendorAggregateContract = {
  prime_vendor_id: string | null;
  current_amount: number | null;
  end_date: string | null;
};

export type VendorAggregateSubcontract = {
  sub_vendor_id: string | null;
};

export type VendorAggregateOpportunity = {
  prime_vendor_id: string | null;
  fit_score: number;
};

export function buildVendorAggregateMap(
  vendorIds: readonly string[],
  contracts: readonly VendorAggregateContract[],
  subcontracts: readonly VendorAggregateSubcontract[],
  opportunities: readonly VendorAggregateOpportunity[],
  today = new Date(),
) {
  const aggregates = new Map<string, VendorAggregate>(
    vendorIds.map((vendorId) => [vendorId, emptyVendorAggregate()]),
  );

  for (const contract of contracts) {
    const aggregate = contract.prime_vendor_id ? aggregates.get(contract.prime_vendor_id) : null;
    if (!aggregate) {
      continue;
    }
    aggregate.totalContracts += 1;
    aggregate.totalCurrentAmount += contract.current_amount ?? 0;
    if (isWithinDays(contract.end_date, today, 180)) {
      aggregate.expiringContracts += 1;
    }
  }

  for (const subcontract of subcontracts) {
    const aggregate = subcontract.sub_vendor_id ? aggregates.get(subcontract.sub_vendor_id) : null;
    if (aggregate) {
      aggregate.subvendorCount += 1;
    }
  }

  for (const opportunity of opportunities) {
    const aggregate = opportunity.prime_vendor_id ? aggregates.get(opportunity.prime_vendor_id) : null;
    if (aggregate && opportunity.fit_score >= 80) {
      aggregate.highScoreOpportunities += 1;
    }
  }

  return aggregates;
}

export function emptyVendorAggregate(): VendorAggregate {
  return {
    totalContracts: 0,
    totalCurrentAmount: 0,
    expiringContracts: 0,
    highScoreOpportunities: 0,
    subvendorCount: 0,
  };
}

function isWithinDays(date: string | null, today: Date, days: number) {
  if (!date) {
    return false;
  }

  const end = new Date(`${date}T00:00:00`);
  if (Number.isNaN(end.getTime())) {
    return false;
  }

  const diff = Math.ceil((end.getTime() - today.getTime()) / 86_400_000);
  return diff >= 0 && diff <= days;
}
