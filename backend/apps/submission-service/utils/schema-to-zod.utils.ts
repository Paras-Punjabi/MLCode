import { z } from 'zod';

export function getZodDataType(dataType: string) {
  switch (dataType) {
    case 'string':
      return z.string();
    case 'number':
      return z.preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
        z.coerce.number().finite(),
      );
    default:
      return z.string();
  }
}

export function getZodSchema(schema: Record<string, string>) {
  const zodSchema: Record<string, z.ZodTypeAny> = {};
  for (const item of Object.keys(schema)) {
    zodSchema[item] = getZodDataType(schema[item]);
  }
  return z.object(zodSchema);
}
