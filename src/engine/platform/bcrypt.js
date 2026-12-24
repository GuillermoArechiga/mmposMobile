import bcrypt from 'bcryptjs'
import { platform } from './platform.js'

// React Native has no Web Crypto for bcryptjs to draw its salts from.
bcrypt.setRandomFallback((length) => Array.from(platform().randomBytes(length)))

export default bcrypt
