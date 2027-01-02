// COPY of mmPosApp/src/main/db/services/item.service.js (npm run engine). Do not edit here.
import { itemReading } from './item/reading.js'
import { itemWriting } from './item/writing.js'
import { itemLifecycle } from './item/lifecycle.js'
import { itemParts } from './item/parts.js'
import { itemRecipes } from './item/recipes.js'
import { itemCosts } from './item/costs.js'

/** Products: each part of the job is in its own file under item/. */
export class ItemService {}

Object.assign(
  ItemService.prototype,
  itemReading,
  itemWriting,
  itemLifecycle,
  itemParts,
  itemRecipes,
  itemCosts
)
