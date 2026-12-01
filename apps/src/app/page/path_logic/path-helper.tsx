'use client';

export interface AidDeliveryPathRequest {
  pathId: string;
  senderCountry: string;
  targetCountry: string;
  resourceKey?: string;
  amount?: number;
  aidType?: string;
  aidReason?: string;
  automaticAid?: boolean;
  attackerCountry?: string;
}

export function dispatchAidDeliveryPath(request: AidDeliveryPathRequest): boolean {
  const isAutomaticAid = request.automaticAid === true;
  if (typeof window === 'undefined') {
    console.error('[AidDeliveryPath] Cannot dispatch an aid route outside the browser.');
    return false;
  }

  if (
    !request.pathId.trim() ||
    !request.senderCountry.trim() ||
    !request.targetCountry.trim() ||
    (!isAutomaticAid && request.aidType !== 'military' && request.aidType !== 'economic' && !request.resourceKey?.trim()) ||
    ((isAutomaticAid || request.aidType !== 'military') && (!Number.isFinite(request.amount) || (request.amount ?? 0) < 5000)) ||
    (request.aidType === 'military' && !isAutomaticAid && !request.attackerCountry?.trim())
  ) {
    console.error('[AidDeliveryPath] Invalid aid route request.', request);
    return false;
  }

  window.dispatchEvent(new CustomEvent('neosantara_diplomacy_path', {
    detail: {
      pathId: request.pathId,
      kind: 'aid-delivery',
      senderCountry: request.senderCountry,
      targetCountry: request.targetCountry,
      resourceKey: request.resourceKey,
      amount: request.amount,
      aidType: request.aidType,
      aidReason: request.aidReason,
      automaticAid: request.automaticAid,
      attackerCountry: request.attackerCountry,
    },
  }));
  return true;
}
