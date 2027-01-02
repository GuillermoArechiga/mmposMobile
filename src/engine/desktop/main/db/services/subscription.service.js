// COPY of mmPosApp/src/main/db/services/subscription.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { rowWriter } from './rowWriter.js'

const UNKNOWN_STATUS = {
  isActive: false,
  plan: null,
  status: 'UNKNOWN',
  daysLeft: null,
  inGracePeriod: false,
  expiresAt: null,
  graceUntil: null
}

const subscriptionRows = rowWriter('subscription', (subscription) => ({
  id: subscription.id,
  userId: subscription.userId,
  businessId: subscription.businessId ?? null,
  plan: subscription.plan,
  status: subscription.status,
  startedAt: subscription.startedAt,
  expiresAt: subscription.expiresAt ?? null,
  graceUntil: subscription.graceUntil ?? null,
  provider: subscription.provider ?? null,
  providerRef: subscription.providerRef ?? null,
  canceledAt: subscription.canceledAt ?? null,
  version: subscription.version ?? 1,
  deviceId: subscription.deviceId ?? null,
  deletedAt: subscription.deletedAt ?? null,
  createdAt: subscription.createdAt,
  updatedAt: subscription.updatedAt
}))

export class SubscriptionService {
  async getAll() {
    return db.all(`SELECT * FROM subscription WHERE deletedAt IS NULL ORDER BY updatedAt DESC`)
  }

  async getById(id) {
    return db.get(`SELECT * FROM subscription WHERE id = ? LIMIT 1`, [id])
  }

  async getActive() {
    return db.get(
      `SELECT * FROM subscription WHERE status = 'ACTIVE' AND deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`
    )
  }

  /**
   * Recomputes subscription active status from raw SQLite fields — used by
   * authService.init() to derive authoritative status offline without trusting
   * the cached boolean stored in localStorage.
   */
  computeStatus(businessId) {
    // 'UNKNOWN' (not null) is deliberate: callers must be able to tell "we have
    // no subscription data for this business" apart from the subscription
    // expired. Both are isActive:false, but only the latter should gate the
    // app — a terminal whose subscription table hasn't synced yet must not be
    // locked out as if it had lapsed.
    if (!businessId) return UNKNOWN_STATUS

    const sub = db.get(
      `SELECT * FROM subscription
       WHERE businessId = ? AND status != 'CANCELED' AND deletedAt IS NULL
       ORDER BY createdAt DESC LIMIT 1`,
      [businessId]
    )

    if (!sub) {
      // No active/expired row exists — check for a canceled one before
      // giving up, so the UI can say your subscription was canceled
      // instead of showing a blank/generic "expired" screen with no plan
      // or date info at all.
      const canceled = db.get(
        `SELECT * FROM subscription
         WHERE businessId = ? AND status = 'CANCELED' AND deletedAt IS NULL
         ORDER BY createdAt DESC LIMIT 1`,
        [businessId]
      )

      if (canceled) {
        return {
          isActive: false,
          plan: canceled.plan,
          status: 'CANCELED',
          expiresAt: canceled.expiresAt,
          graceUntil: null,
          daysLeft: null,
          inGracePeriod: false,
          canceledAt: canceled.canceledAt
        }
      }

      return UNKNOWN_STATUS
    }

    const nowMs = Date.now()
    const expiresAtMs = sub.expiresAt ? new Date(sub.expiresAt).getTime() : null
    const graceUntilMs = sub.graceUntil ? new Date(sub.graceUntil).getTime() : null

    const notExpired = !expiresAtMs || expiresAtMs > nowMs
    const inGracePeriod = !notExpired && !!graceUntilMs && graceUntilMs > nowMs
    const isActive = sub.status === 'ACTIVE' && (notExpired || inGracePeriod)
    const daysLeft = expiresAtMs ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 86_400_000)) : null

    return {
      isActive,
      plan: sub.plan,
      status: sub.status,
      expiresAt: sub.expiresAt,
      graceUntil: sub.graceUntil,
      daysLeft,
      inGracePeriod
    }
  }

  async upsert(subscription) {
    return subscriptionRows.save(subscription)
  }

  bulkUpsert(list = []) {
    return subscriptionRows.saveAll(list)
  }

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM subscription WHERE updatedAt > ? ORDER BY updatedAt ASC`, [since])
  }

  async create() {
    throw new Error('Subscriptions are managed by the server')
  }
  async update() {
    throw new Error('Subscriptions are managed by the server')
  }
  async toggle() {
    throw new Error('Subscriptions are managed by the server')
  }
}
