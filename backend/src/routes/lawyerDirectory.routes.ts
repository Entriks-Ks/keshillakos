import { Router } from 'express'
import { getDirectoryLawyer } from '../services/lawyerDirectoryService'

/** Public profile data for lawyers listed from the OAK register (not registered Keshillohu providers). */
const router = Router()

router.get('/:id', async (req, res) => {
  try {
    const lawyer = await getDirectoryLawyer(req.params.id)
    res.set('Cache-Control', 'no-store')
    if (!lawyer) return res.status(404).json({ message: 'Lawyer not found' })
    res.json({ lawyer })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Server error' })
  }
})

export default router
