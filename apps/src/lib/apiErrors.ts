import type {
  InterpolationParams,
  TranslationKey,
} from '@/app/page/paused_menu/terjemahan_paused_menu/types';

export const API_ERROR_CODES = {
  icbmDataLoadFailed: 'icbmDataLoadFailed',
  queryParametersInvalid: 'queryParametersInvalid',
  taxDataLoadFailed: 'taxDataLoadFailed',
  countryProfileReadOnly: 'countryProfileReadOnly',
  productionCategoryNotFound: 'productionCategoryNotFound',
  buildingRequirementsNotFound: 'buildingRequirementsNotFound',
  productionRequirementsLoadFailed: 'productionRequirementsLoadFailed',
  priceDataLoadFailed: 'priceDataLoadFailed',
  savePayloadTooLarge: 'savePayloadTooLarge',
  saveJsonInvalid: 'saveJsonInvalid',
  savePayloadInvalid: 'savePayloadInvalid',
  saveVersionRequired: 'saveVersionRequired',
  saveConflict: 'saveConflict',
  travelRouteSame: 'travelRouteSame',
  travelFuelRouteNotFound: 'travelFuelRouteNotFound',
  travelFuelDataLoadFailed: 'travelFuelDataLoadFailed',
  tourismDataLoadFailed: 'tourismDataLoadFailed',
  simulationOriginInvalid: 'simulationOriginInvalid',
  simulationPayloadTooLarge: 'simulationPayloadTooLarge',
  simulationJsonInvalid: 'simulationJsonInvalid',
  simulationTimingInvalid: 'simulationTimingInvalid',
  checkoutBankRequired: 'checkoutBankRequired',
  checkoutRateLimited: 'checkoutRateLimited',
  checkoutInvalid: 'checkoutInvalid',
  checkoutPackageUnavailable: 'checkoutPackageUnavailable',
  checkoutItemAlreadyOwned: 'checkoutItemAlreadyOwned',
  checkoutPendingLimit: 'checkoutPendingLimit',
  checkoutPaymentFailed: 'checkoutPaymentFailed',
  checkoutFailed: 'checkoutFailed',
  midtransPayloadInvalid: 'midtransPayloadInvalid',
  midtransSignatureInvalid: 'midtransSignatureInvalid',
  midtransAmountMismatch: 'midtransAmountMismatch',
  midtransOrderMismatch: 'midtransOrderMismatch',
  midtransCurrencyUnsupported: 'midtransCurrencyUnsupported',
  midtransNotificationFailed: 'midtransNotificationFailed',
  walletLoadFailed: 'walletLoadFailed',
  gemsRequestInvalid: 'gemsRequestInvalid',
  gemsBalanceInsufficient: 'gemsBalanceInsufficient',
  gemsSpendConflict: 'gemsSpendConflict',
  gemsSpendIdInvalid: 'gemsSpendIdInvalid',
  gemsSpendFailed: 'gemsSpendFailed',
  neoClaimRequestInvalid: 'neoClaimRequestInvalid',
  neoBalanceInsufficient: 'neoBalanceInsufficient',
  neoClaimConflict: 'neoClaimConflict',
  neoClaimIdInvalid: 'neoClaimIdInvalid',
  neoClaimFailed: 'neoClaimFailed',
  neoConfirmRequestInvalid: 'neoConfirmRequestInvalid',
  neoClaimNotFound: 'neoClaimNotFound',
  neoConfirmFailed: 'neoConfirmFailed',
  orderNotFound: 'orderNotFound',
  orderStatusLoadFailed: 'orderStatusLoadFailed',
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

export interface ApiErrorResponse {
  error?: string;
  errorCode?: string;
  errorParams?: InterpolationParams;
}

const apiErrorCodeValues = new Set<string>(Object.values(API_ERROR_CODES));

export function createApiErrorPayload(
  errorCode: ApiErrorCode,
  errorParams?: InterpolationParams,
) {
  return {
    error: 'Request failed',
    errorCode,
    ...(errorParams ? { errorParams } : {}),
  };
}

export function getApiErrorTranslationKey(errorCode: unknown): TranslationKey | null {
  if (typeof errorCode !== 'string' || !apiErrorCodeValues.has(errorCode)) {
    return null;
  }
  return `common.apiErrors.${errorCode}`;
}

export function localizeApiError(
  errorCode: unknown,
  errorParams: unknown,
  translate: (key: TranslationKey, params?: InterpolationParams) => string,
): string | null {
  const translationKey = getApiErrorTranslationKey(errorCode);
  if (!translationKey) return null;

  let params: InterpolationParams | undefined;
  if (
    typeof errorParams === 'object' &&
    errorParams !== null &&
    !Array.isArray(errorParams) &&
    Object.values(errorParams).every((value) => typeof value === 'string' || typeof value === 'number')
  ) {
    params = {};
    for (const [key, value] of Object.entries(errorParams)) {
      if (typeof value === 'string' || typeof value === 'number') {
        params[key] = value;
      }
    }
  }

  return translate(translationKey, params);
}
