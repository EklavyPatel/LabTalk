export const glossarySource = 'https://medlineplus.gov/lab-tests/complete-blood-count-cbc/'
const terms = [
  [/^(ha?emoglobin|hb|hgb)$/i, 'Hemoglobin is the protein in red blood cells that carries oxygen.', 'Hemoglobin laal blood cells ka protein hai jo oxygen le jaata hai.'],
  [/^(red blood cells?|rbc)( count)?$/i, 'This counts the red cells that carry oxygen around your body.', 'Yeh oxygen le jaane wale laal blood cells ki ginti hai.'],
  [/^(white blood cells?|wbc|total leukocyte)( count)?$/i, 'This counts white cells, which help your body fight infection.', 'Yeh infection se ladne wale safed blood cells ki ginti hai.'],
  [/^(platelets?|plt)( count)?$/i, 'Platelets help form clots that stop bleeding. This test counts them.', 'Platelets khoon behna rokne ke liye clot banaate hain. Yeh unki ginti hai.'],
  [/^(ha?ematocrit|hct|pcv)$/i, 'Hematocrit measures the share of your blood volume taken up by red cells.', 'Hematocrit batata hai ki khoon ka kitna hissa laal blood cells hain.'],
  [/^(mcv|mean corpuscular volume)$/i, 'MCV measures the average size of your red blood cells.', 'MCV laal blood cells ka average size batata hai.']
] as const
export function explain(name: string, lang: string) {
  const hi = /^(hi|hinglish)/i.test(lang)
  const term = terms.find(([pattern]) => pattern.test(name.trim()) || name.split(/[()]/).some(word => pattern.test(word.trim())))
  return term ? term[hi ? 2 : 1] : hi ? 'Is test ki explanation abhi available nahi hai.' : 'An explanation is unavailable for this test.'
}
