const express = require('express');
const User = require('../models/User');
const { ah, HttpError } = require('../middleware/errors');

const router = express.Router();

// GET /api/users/:id/avatar — a person's profile photo.
// <img> tags can't send the login token, so this is public, like Gravatar: it needs the
// person's id, which only their family sees. The ?v= version in the URL changes with each new
// photo, so the image can be cached for a long time.
router.get(
  '/:id/avatar',
  ah(async (req, res) => {
    if (!/^[0-9a-fA-F]{24}$/.test(req.params.id)) throw new HttpError(404, 'Not found');
    const user = await User.findById(req.params.id).select('+avatarData +avatarMime avatarVersion');
    if (!user || !user.avatarVersion || !user.avatarData) throw new HttpError(404, 'Not found');
    res.set('Content-Type', user.avatarMime || 'image/jpeg');
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.set('X-Content-Type-Options', 'nosniff');
    res.send(user.avatarData);
  })
);

module.exports = router;
