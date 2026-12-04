const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const LOCAL_UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

function saveLocally(file, req) {
  if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
    fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  }
  const safeName = (file.originalname || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${Date.now()}-${safeName}`;
  const fullPath = path.join(LOCAL_UPLOAD_DIR, fileName);
  fs.writeFileSync(fullPath, file.buffer);
  const baseUrl = req ? `${req.protocol}://${req.get('host')}` : '';
  return {
    url: `${baseUrl}/uploads/${fileName}`,
    publicId: fileName,
    fileName: file.originalname || fileName,
    mimeType: file.mimetype,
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
        access_mode: 'public',
      });
      return {
        url: result.secure_url,
        publicId: result.public_id,
        fileName: file.originalname,
        mimeType: file.mimetype,
      };
    } catch (err) {
      console.warn('Cloudinary image upload failed, falling back to local storage:', err.message);
    }
  }

  return saveLocally(file, req);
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
        access_mode: 'public',
      });
      return {
        url: result.secure_url,
        publicId: result.public_id,
        fileName: file.originalname,
        mimeType: file.mimetype,
      };
    } catch (err) {
      console.warn('Cloudinary file upload failed, falling back to local storage:', err.message);
    }
  }

  return saveLocally(file, req);
}

module.exports = { cloudinary, uploadImage, uploadFile, LOCAL_UPLOAD_DIR };
