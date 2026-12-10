"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lawyerDirectoryService_1 = require("../services/lawyerDirectoryService");
/** Public profile data for lawyers listed from the OAK register (not registered Keshillohu providers). */
const router = (0, express_1.Router)();
router.get('/:id', async (req, res) => {
    try {
        const lawyer = await (0, lawyerDirectoryService_1.getDirectoryLawyer)(req.params.id);
        res.set('Cache-Control', 'no-store');
        if (!lawyer)
            return res.status(404).json({ message: 'Lawyer not found' });
        res.json({ lawyer });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
});
exports.default = router;
//# sourceMappingURL=lawyerDirectory.routes.js.map