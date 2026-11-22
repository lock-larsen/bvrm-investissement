export const countries = {
  CI:'Côte d’Ivoire', SN:'Sénégal', BF:'Burkina Faso', ML:'Mali', BJ:'Bénin',
  TG:'Togo', NE:'Niger', GW:'Guinée-Bissau', OTHER:'Diaspora',
  AO:'Angola', CM:'Cameroun', CF:'République centrafricaine', TD:'Tchad',
  CG:'République du Congo', CD:'République démocratique du Congo', GQ:'Guinée équatoriale',
  GA:'Gabon', ST:'Sao Tomé-et-Principe',
} as const;
export const phonePrefixes: Record<keyof typeof countries, string> = {
  CI:'+225', SN:'+221', BF:'+226', ML:'+223', BJ:'+229', TG:'+228', NE:'+227', GW:'+245',
  OTHER:'', AO:'+244', CM:'+237', CF:'+236', TD:'+235', CG:'+242', CD:'+243', GQ:'+240', GA:'+241', ST:'+239',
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
