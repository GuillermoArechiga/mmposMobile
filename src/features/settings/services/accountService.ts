import { gql } from '../../../shared/api/gql.ts'
import { accountDeletionSchema } from '../schemas.ts'

const DELETE_MY_ACCOUNT = `mutation DeleteMyAccount($password: String!) { deleteMyAccount(password: $password) { success message } }`

export const accountService = {
  /** Null when the account is gone, or the server's code saying why not. Never retried on its own. */
  async deleteMyAccount(password: string): Promise<string | null> {
    const { deleteMyAccount } = await gql.request(DELETE_MY_ACCOUNT, { password }, { schema: accountDeletionSchema })
    return deleteMyAccount.success ? null : (deleteMyAccount.message ?? 'FAILED')
  }
}
