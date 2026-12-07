const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const Media = require('../models/Media');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const LOCAL_UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

function getPublicBaseUrl(req) {
  if (!req) return '';
  const forwardedProto = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const host = req.get('host') || '';
  const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const proto = forwardedProto || (isLocalHost ? req.protocol : 'https');
  return `${proto}://${host}`;
}

async function saveToDatabase(file, req) {
  const doc = await Media.create({
    fileName: file.originalname || `upload-${Date.now()}`,
    mimeType: file.mimetype || 'application/octet-stream',
    data: file.buffer,
  });
  const baseUrl = getPublicBaseUrl(req);
  return {
    url: `${baseUrl}/api/uploads/media/${doc._id}`,
    publicId: doc._id.toString(),
    fileName: doc.fileName,
    mimeType: doc.mimeType,
  };
}

async function uploadImage(file, req) {
  const hasCloudinary =
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET;

  if (hasCloudinary) {
    try {
      const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      const result = await cloudinary.uploader.upload(dataUri, {
        folder: 'hztms',
        resource_type: 'image',
      });
      return {
        url: result.secure_url,
        publicId: result.public_id,
        fileName: file.originalname,
        mimeType: file.mimetype,
      };
    } catch (err) {
      console.warn('Cloudinary image upload failed, falling back to DB media storage:', err.message);
    }
  }

  return saveToDatabase(file, req);
}

async function uploadFile(file, req) {
  const isImage = file.mimetype.startsWith('image/');
  const hasCloudinary =
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET;

  if (hasCloudinary) {
    try {
      const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      const result = await cloudinary.uploader.upload(dataUri, {
        folder: 'hztms/documents',
        resource_type: isImage ? 'image' : 'raw',
      });
      return {
        url: result.secure_url,
        publicId: result.public_id,
        fileName: file.originalname,
        mimeType: file.mimetype,
      };
    } catch (err) {
      console.warn('Cloudinary file upload failed, falling back to DB media storage:', err.message);
    }
  }

  return saveToDatabase(file, req);
}

module.exports = { cloudinary, uploadImage, uploadFile, LOCAL_UPLOAD_DIR };
