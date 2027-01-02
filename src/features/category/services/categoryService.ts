import { ensureSaved } from '../../../shared/api/ensureSaved.ts'
import { gql } from '../../../shared/api/gql.ts'
import { categoriesResponseSchema, categoryMutationSchema, type CategoryRow } from '../schemas.ts'

const FIELDS = 'id name isActive createdAt updatedAt'
const LIST = `query Categories { categories { ${FIELDS} } }`
const CREATE = `mutation CreateCategory($input: CreateCategoryInput!) { createCategory(input: $input) { success message category { ${FIELDS} } } }`
const UPDATE = `mutation UpdateCategory($input: UpdateCategoryInput!) { updateCategory(input: $input) { success message category { ${FIELDS} } } }`
const ENABLE = `mutation EnableCategory($id: ID!) { enableCategory(id: $id) { success message category { id isActive } } }`
const DISABLE = `mutation DisableCategory($id: ID!) { disableCategory(id: $id) { success message category { id isActive } } }`

export const categoryApi = {
  async list(): Promise<CategoryRow[]> {
    return (await gql.request(LIST, {}, { schema: categoriesResponseSchema })).categories
  },
  async create(name: string): Promise<CategoryRow | null> {
    const r = (await gql.request(CREATE, { input: { name } }, { schema: categoryMutationSchema('createCategory') })).createCategory
    ensureSaved(r)
    return (r.category as CategoryRow | null | undefined) ?? null
  },
  async rename(id: string, name: string): Promise<void> {
    ensureSaved((await gql.request(UPDATE, { input: { id, name } }, { schema: categoryMutationSchema('updateCategory') })).updateCategory)
  },
  async setActive(id: string, active: boolean): Promise<void> {
    if (active) ensureSaved((await gql.request(ENABLE, { id }, { schema: categoryMutationSchema('enableCategory') })).enableCategory)
    else ensureSaved((await gql.request(DISABLE, { id }, { schema: categoryMutationSchema('disableCategory') })).disableCategory)
  }
}
