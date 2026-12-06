import { createTask13Model, type Model } from '$lib/domain';
import type { CachedPublicTemplate } from '$lib/db/offline-templates';

const WHAT_IF = {
  resource_pct: 0.1,
  modernization_pct: 0.1,
  price_pct: 0.15,
};

function withWhatIfDefaults(model: Model): Model {
  return { ...model, what_if_defaults: { ...WHAT_IF } };
}

/**
 * Fixed ids for the offline-bundled public catalog (independent of cloud UUIDs).
 * Used only when the public-templates IDB cache is empty.
 */
export const BUNDLED_PUBLIC_TEMPLATES: CachedPublicTemplate[] = [
  {
    id: 'b0000000-0000-4000-8000-000000000013',
    title: 'Задача 13',
    owner_id: null,
    model: createTask13Model(),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000001',
    title: 'Столовая',
    owner_id: null,
    model: withWhatIfDefaults({
      schema_version: 1,
      resources: ['Время повара', 'Мясо', 'Овощи', 'Плита (конфорки)'],
      products: ['Борщ', 'Плов', 'Котлета с пюре', 'Салат'],
      A: [
        [6, 9, 8, 3],
        [40, 120, 100, 0],
        [150, 60, 200, 250],
        [3, 4, 3, 0],
      ],
      b: [480, 12000, 30000, 240],
      c: [45, 70, 65, 25],
      resource_units: ['мин', 'г', 'г', 'конфорко-мин'],
      product_units: ['порц', 'порц', 'порц', 'порц'],
      objective_unit: 'руб.',
      what_if_defaults: { ...WHAT_IF },
    }),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000002',
    title: 'Марсианская экспедиция',
    owner_id: null,
    model: withWhatIfDefaults({
      schema_version: 1,
      resources: ['Масса', 'Объём', 'Энергопотребление', 'Время экипажа'],
      products: ['Спектрометр', 'Буровая установка', 'Солнечные панели', 'Теплица'],
      A: [
        [40, 120, 60, 90],
        [2, 5, 8, 6],
        [5, 30, -10, 15],
        [4, 12, 3, 20],
      ],
      b: [1500, 100, 200, 240],
      c: [50, 140, 30, 90],
      resource_units: ['кг', 'м³', 'кВт·ч', 'чел.-ч'],
      product_units: ['шт', 'шт', 'шт', 'шт'],
      objective_unit: 'баллов',
      what_if_defaults: { ...WHAT_IF },
    }),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000003',
    title: 'Инвестиционный портфель',
    owner_id: null,
    model: withWhatIfDefaults({
      schema_version: 1,
      resources: ['Бюджет', 'Риск (баллы)', 'Ликвидность (дефицит)', 'Управленческое время'],
      products: ['Облигации', 'Акции IT', 'Недвижимость', 'Золото'],
      A: [
        [1, 1, 1, 1],
        [1, 6, 4, 2],
        [2, 1, 6, 1],
        [1, 5, 3, 1],
      ],
      b: [1000, 3500, 2800, 2400],
      c: [5, 12, 9, 4],
      resource_units: ['тыс. у.е.', 'баллов', 'баллов', 'ч'],
      product_units: ['тыс. у.е.', 'тыс. у.е.', 'тыс. у.е.', 'тыс. у.е.'],
      objective_unit: '% годовых',
      what_if_defaults: { ...WHAT_IF },
    }),
  },
];
