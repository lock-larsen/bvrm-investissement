export const countries = {
  CI:'Côte d’Ivoire', SN:'Sénégal', BF:'Burkina Faso', ML:'Mali', BJ:'Bénin',
  TG:'Togo', NE:'Niger', GW:'Guinée-Bissau',
  AO:'Angola', CM:'Cameroun', CF:'République centrafricaine', TD:'Tchad',
  CG:'République du Congo', CD:'République démocratique du Congo', GQ:'Guinée équatoriale',
  GA:'Gabon', ST:'Sao Tomé-et-Principe', ZZ:'Autre pays',
} as const;
export const phonePrefixes: Record<keyof typeof countries, string> = {
  CI:'+225', SN:'+221', BF:'+226', ML:'+223', BJ:'+229', TG:'+228', NE:'+227', GW:'+245',
  AO:'+244', CM:'+237', CF:'+236', TD:'+235', CG:'+242', CD:'+243', GQ:'+240', GA:'+241', ST:'+239', ZZ:'',
};
export const identityTypes = {
  CNI:'identity-card', Passeport:'passport', 'Carte de séjour':'residence-card',
} as const;
export const maxDocumentSize = 4 * 1024 * 1024;
export const passwordRequirements = [
  { label: '8 caractères minimum', test: (value: string) => value.length >= 8 },
  { label: 'Une majuscule', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'Une minuscule', test: (value: string) => /[a-z]/.test(value) },
  { label: 'Un chiffre', test: (value: string) => /\d/.test(value) },
  { label: 'Un caractère spécial', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

export function isStrongPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128 &&
    passwordRequirements.every((rule) => rule.test(value));
}

export type Identity = {
  firstName: string;
  lastName: string;
  phone: string;
  country: string;
};

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function accountIdentity(input: Record<string, unknown>): Identity | null {
  const firstName = typeof input.firstName === 'string' ? input.firstName.trim() : '';
  const lastName = typeof input.lastName === 'string' ? input.lastName.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  if (firstName.length < 1 || firstName.length > 80 ||
    lastName.length < 1 || lastName.length > 80 ||
    `${firstName} ${lastName}`.trim().length > 120 ||
    !/^\+[1-9][0-9]{7,14}$/.test(phone) ||
    typeof input.country !== 'string' || !Object.hasOwn(countries, input.country)) return null;
  return { firstName, lastName, phone, country: input.country };
}
