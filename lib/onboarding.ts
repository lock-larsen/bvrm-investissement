export const countries = {
  CI:'Côte d’Ivoire', SN:'Sénégal', BF:'Burkina Faso', ML:'Mali', BJ:'Bénin',
  TG:'Togo', NE:'Niger', GW:'Guinée-Bissau', OTHER:'Diaspora',
} as const;
export const identityTypes = {
  CNI:'identity-card', Passeport:'passport', 'Carte de séjour':'residence-card',
} as const;
export const maxDocumentSize = 4 * 1024 * 1024;
