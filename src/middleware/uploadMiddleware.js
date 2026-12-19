const multer = require('multer');
const path = require('path');
const {
  DOWNLOADS_DIR,
  BLOG_IMAGES_DIR,
  ALLOWED_DOWNLOAD_TYPES,
  ALLOWED_IMAGE_TYPES,
  generateSafeFilename,
} = require('../utils/storage');

// Configure disk storage for Downloads
const downloadStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, DOWNLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = generateSafeFilename(file.originalname);
    cb(null, safeName);
  },
});

function downloadFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMime = ALLOWED_DOWNLOAD_TYPES[ext];

  if (!allowedMime) {
    return cb(new Error(`File extension "${ext}" is not permitted for upload. Allowed extensions: ${Object.keys(ALLOWED_DOWNLOAD_TYPES).join(', ')}`), false);
  }

  cb(null, true);
}

const uploadDownload = multer({
  storage: downloadStorage,
  limits: {
    fileSize: parseInt(process.env.MAX_UPLOAD_SIZE_BYTES || '15728640', 10), // 15MB
  },
  fileFilter: downloadFileFilter,
});

// Configure disk storage for Blog Images
const blogImageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, BLOG_IMAGES_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = generateSafeFilename(file.originalname);
    cb(null, safeName);
  },
});

function blogImageFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMime = ALLOWED_IMAGE_TYPES[ext];

  if (!allowedMime || (!file.mimetype.startsWith('image/') && file.mimetype !== 'image/svg+xml')) {
    return cb(new Error('Only JPEG, PNG, WebP, and SVG images are permitted.'), false);
  }

  cb(null, true);
}

const uploadBlogImage = multer({
  storage: blogImageStorage,
  limits: {
    fileSize: 3 * 1024 * 1024, // 3MB limit
  },
  fileFilter: blogImageFileFilter,
});

// Configure disk storage for News Posters
const newsPosterStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { NEWS_POSTERS_DIR } = require('../utils/storage');
    cb(null, NEWS_POSTERS_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = generateSafeFilename(file.originalname);
    cb(null, safeName);
  },
});

const uploadNewsPoster = multer({
  storage: newsPosterStorage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit for high-res posters
  },
  fileFilter: blogImageFileFilter,
});

// Configure disk storage for Home Sliders
const sliderStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { SLIDERS_DIR } = require('../utils/storage');
    cb(null, SLIDERS_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = generateSafeFilename(file.originalname);
    cb(null, safeName);
  },
});

const uploadSlider = multer({
  storage: sliderStorage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: blogImageFileFilter,
});

// Configure disk storage for Dynamic Page Assets (Images & File Attachments)
const pageAssetStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { PAGE_ASSETS_DIR } = require('../utils/storage');
    cb(null, PAGE_ASSETS_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = generateSafeFilename(file.originalname);
    cb(null, safeName);
  },
});

const uploadPageImage = multer({
  storage: pageAssetStorage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: blogImageFileFilter,
});

const uploadPageAttachment = multer({
  storage: pageAssetStorage,
  limits: {
    fileSize: parseInt(process.env.MAX_UPLOAD_SIZE_BYTES || '15728640', 10), // 15MB
  },
  fileFilter: downloadFileFilter,
});

// Configure disk storage for Job Vacancy Assets (Posters & Attachments)
const jobAssetStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { JOB_ASSETS_DIR } = require('../utils/storage');
    cb(null, JOB_ASSETS_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = generateSafeFilename(file.originalname);
    cb(null, safeName);
  },
});

function jobAssetFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (file.fieldname === 'poster') {
    const allowedMime = ALLOWED_IMAGE_TYPES[ext];
    if (!allowedMime || (!file.mimetype.startsWith('image/') && file.mimetype !== 'image/svg+xml')) {
      return cb(new Error('Poster file type is not permitted. Allowed images: JPEG, PNG, WebP, SVG.'), false);
    }
    return cb(null, true);
  }

  const allowedMime = ALLOWED_DOWNLOAD_TYPES[ext] || ALLOWED_IMAGE_TYPES[ext];
  if (!allowedMime) {
    return cb(new Error(`Attachment extension "${ext}" is not permitted for upload.`), false);
  }
  cb(null, true);
}

const uploadJobAssets = multer({
  storage: jobAssetStorage,
  limits: {
    fileSize: parseInt(process.env.MAX_UPLOAD_SIZE_BYTES || '15728640', 10), // 15MB
  },
  fileFilter: jobAssetFileFilter,
});

module.exports = {
  uploadDownload,
  uploadBlogImage,
  uploadNewsPoster,
  uploadSlider,
  uploadPageImage,
  uploadPageAttachment,
  uploadJobAssets,
};
