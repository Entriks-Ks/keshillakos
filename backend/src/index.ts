import './config/loadEnv'
import cors from 'cors'
import compression from 'compression'
import express from 'express'
import http from 'http'
import mongoose from 'mongoose'
import { connectDB, isMongoReady } from './config/db'
import authRoutes from './routes/auth.routes'
import adminUsersRoutes from './routes/adminUsers.routes'
import availabilityRoutes from './routes/availability.routes'
import domainRoutes from './routes/domain.routes'
import catalogRoutes from './routes/catalog.routes'
import expertRoutes from './routes/expert.routes'
import businessRoutes from './routes/business.routes'
import providerProfileRoutes from './routes/providerProfile.routes'
import lawyerDirectoryRoutes from './routes/lawyerDirectory.routes'
import matchRoutes from './routes/match.routes'
import ratingRoutes from './routes/rating.routes'
import requestRoutes from './routes/request.routes'
import providerRoutes from './routes/provider.routes'
import appointmentRoutes from './routes/appointment.routes'
import onboardingRoutes from './routes/onboarding.routes'
import serviceRoutes from './routes/service.routes'
import serviceOfferRoutes from './routes/serviceOffer.routes'
import chatRoutes from './routes/chat.routes'
import feedbackRoutes from './routes/feedback.routes'
import planRoutes from './routes/plan.routes'
import mediaRoutes from './routes/media.routes'
import aiChatRoutes from './routes/aiChat.routes'
import communityRoutes from './routes/community.routes'
import callRoutes from './routes/call.routes'
import { registerChatHandlers } from './services/chatSocket'
import { registerCallHandlers } from './services/callSocket'
import { attachRealtimeSocket } from './services/socketServer'
import { Notification } from './models/Notification'
import { ChatBlock } from './models/ChatBlock'
import { PlatformFeedback } from './models/PlatformFeedback'
import { Call } from './models/Call'
import { EmailVerificationCode } from './models/EmailVerificationCode'
import { logEmailVerificationConfig } from './services/emailVerificationService'
import notificationRoutes from './routes/notification.routes'
import { publicCache } from './middleware/publicCache'

const app = express()
const PORT = Number(process.env.PORT) || 4000

// Behind a reverse proxy/load balancer, TRUST_PROXY makes req.ip the client address (used by auth rate limits).
// Accepts what Express accepts: a hop count ("1"), "true", or a comma-separated list of trusted addresses/subnets.
const trustProxy = process.env.TRUST_PROXY?.trim()
if (trustProxy) {
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy)
}

app.use(cors({ origin: true, credentials: true }))
// Negotiate Brotli/gzip; leave already-compressed images and tiny responses alone.
app.use(compression())
app.use(publicCache)
app.use(express.json())
app.use('/media', mediaRoutes)

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mongo: isMongoReady() ? 'connected' : 'disconnected',
    db: mongoose.connection.name || null,
  })
})

app.use('/api/notifications', notificationRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/onboarding', onboardingRoutes)
app.use('/api/admin/users', adminUsersRoutes)
app.use('/api/availability', availabilityRoutes)
app.use('/api/domains', domainRoutes)
app.use('/api/v1', catalogRoutes)
app.use('/api/services', serviceRoutes)
app.use('/api/service-offers', serviceOfferRoutes)
app.use('/api/experts', expertRoutes)
app.use('/api/businesses', businessRoutes)
app.use('/api/providers', providerProfileRoutes)
app.use('/api/lawyer-directory', lawyerDirectoryRoutes)
app.use('/api/providers', providerRoutes)
app.use('/api/match', matchRoutes)
app.use('/api/ratings', ratingRoutes)
app.use('/api/requests', requestRoutes)
app.use('/api/appointments', appointmentRoutes)
app.use('/api/chat', chatRoutes)
app.use('/api/feedback', feedbackRoutes)
app.use('/api/plans', planRoutes)
app.use('/api/ai', aiChatRoutes)
app.use('/api/community', communityRoutes)
app.use('/api/calls', callRoutes)

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err)
    res.status(500).json({ message: err.message || 'Server error' })
  },
)

async function start() {
  try {
    await connectDB()
    await Notification.init()
    await Promise.all([ChatBlock.init(), PlatformFeedback.init(), Call.init(), EmailVerificationCode.init()])
    // Clean up any dangling calls orphaned from prior server restarts
    await Call.updateMany(
      { status: { $in: ['ringing', 'accepted'] } },
      { $set: { status: 'completed', endedAt: new Date() } },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('MongoDB connection failed:', message)
    if (message.includes('IP') || message.includes('whitelist')) {
      console.error(
        'Hap MongoDB Atlas → Network Access → Add IP Address → Allow Access from Anywhere (0.0.0.0/0) ose shto IP-në tënde.',
      )
    }
    process.exit(1)
  }

  logEmailVerificationConfig()
  const server = http.createServer(app)
  const io = attachRealtimeSocket(server)
  registerChatHandlers(io)
  registerCallHandlers(io)

  server.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`)
  })
}

start().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
