import { ensureSaved } from '../../../shared/api/ensureSaved.ts'
import { gql } from '../../../shared/api/gql.ts'
import { userMutationSchema, userResponseSchema, usersResponseSchema, type User } from '../schemas.ts'

const FIELDS = 'id name lastName email phone phonePrefix role businessId locationId business { id name language } location { id name } isActive hasPin deletedAt createdAt updatedAt'
const MUTATION_FIELDS = 'id name lastName email phone phonePrefix role businessId locationId location { id name } isActive hasPin deletedAt'

const USERS = `query Users { users { ${FIELDS} } }`
const USER = `query User($id: ID!) { user(id: $id) { ${FIELDS} } }`
const CREATE = `mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { success message user { ${MUTATION_FIELDS} } } }`
const UPDATE = `mutation UpdateUser($input: UpdateUserInput!) { updateUser(input: $input) { success message user { ${MUTATION_FIELDS} } } }`
const ENABLE = `mutation EnableUser($id: ID!) { enableUser(id: $id) { success message user { id isActive } } }`
const DISABLE = `mutation DisableUser($id: ID!) { disableUser(id: $id) { success message user { id isActive } } }`
const DELETE = `mutation DeleteUser($id: ID!) { deleteUser(id: $id) { success message user { id deletedAt } } }`

export const userService = {
  async list(): Promise<User[]> {
    return (await gql.request(USERS, {}, { schema: usersResponseSchema })).users
  },
  async get(id: string): Promise<User | null> {
    return (await gql.request(USER, { id }, { schema: userResponseSchema })).user ?? null
  },
  async create(input: Record<string, unknown>) {
    return ensureSaved((await gql.request(CREATE, { input }, { schema: userMutationSchema('createUser') })).createUser).user
  },
  async update(input: Record<string, unknown>) {
    return ensureSaved((await gql.request(UPDATE, { input }, { schema: userMutationSchema('updateUser') })).updateUser).user
  },
  async setActive(id: string, active: boolean): Promise<void> {
    if (active) ensureSaved((await gql.request(ENABLE, { id }, { schema: userMutationSchema('enableUser') })).enableUser)
    else ensureSaved((await gql.request(DISABLE, { id }, { schema: userMutationSchema('disableUser') })).disableUser)
  },
  /** Soft delete: the user moves to the Deleted tab and can be restored. */
  async remove(id: string): Promise<void> {
    ensureSaved((await gql.request(DELETE, { id }, { schema: userMutationSchema('deleteUser') })).deleteUser)
  },
  /** Undo a soft delete (the web does it through updateUser with deletedAt: null). */
  async restore(id: string): Promise<void> {
    ensureSaved((await gql.request(UPDATE, { input: { id, deletedAt: null } }, { schema: userMutationSchema('updateUser') })).updateUser)
  }
}
