const db = require('../config/database');
const { slugify } = require('../utils/slugify');

function parseBool(val, defaultVal = false) {
  if (val === undefined || val === null || val === '') return defaultVal;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') return val.trim().toLowerCase() === 'true' || val.trim() === '1';
  return Boolean(val);
}

/**
 * Normalizes and formats a vacancy database record.
 */
function hydrateJob(row) {
  if (!row) return null;
  let parsedBlocks = [];
  if (Array.isArray(row.blocks)) {
    parsedBlocks = row.blocks;
  } else if (typeof row.blocks === 'string') {
    try {
      parsedBlocks = JSON.parse(row.blocks);
    } catch (_) {
      parsedBlocks = [];
    }
  }
  return {
    ...row,
    blocks: parsedBlocks,
    poster_url: row.poster_url || null,
    view_count: Number(row.view_count) || 0,
    display_order: Number(row.display_order) || 0,
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    last_date: row.last_date ? (row.last_date instanceof Date ? row.last_date.toISOString().split('T')[0] : String(row.last_date).split('T')[0]) : null,
  };
}

/**
 * Ensure a candidate slug is unique across job_vacancies.
 */
async function ensureUniqueSlug(desiredSlug, excludeId = null) {
  let candidate = slugify(desiredSlug);
  if (!candidate) candidate = 'job-vacancy';

  let suffix = 1;
  let current = candidate;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const query = excludeId
      ? 'SELECT id FROM job_vacancies WHERE slug = $1 AND id <> $2 LIMIT 1;'
      : 'SELECT id FROM job_vacancies WHERE slug = $1 LIMIT 1;';
    const params = excludeId ? [current, excludeId] : [current];
    const res = await db.query(query, params);
    if (res.rows.length === 0) {
      return current;
    }
    suffix += 1;
    current = `${candidate}-${suffix}`;
  }
}

/**
 * Retrieve paginated job vacancies with optional search and active filters.
 */
async function findAll({
  onlyActive = false,
  search = null,
  page = 1,
  limit = 20,
  isFeatured = null,
} = {}) {
  const whereClauses = [];
  const params = [];

  if (onlyActive) {
    params.push(true);
    whereClauses.push(`is_active = $${params.length}`);
  }

  if (isFeatured !== null && isFeatured !== undefined) {
    params.push(Boolean(isFeatured));
    whereClauses.push(`is_featured = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    whereClauses.push(`(
      LOWER(title) LIKE $${params.length}
      OR LOWER(COALESCE(department, '')) LIKE $${params.length}
      OR LOWER(COALESCE(category_no, '')) LIKE $${params.length}
      OR LOWER(COALESCE(location, '')) LIKE $${params.length}
      OR LOWER(COALESCE(qualification, '')) LIKE $${params.length}
      OR LOWER(COALESCE(description, '')) LIKE $${params.length}
    )`);
  }

  const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countQuery = `SELECT COUNT(*)::int as total FROM job_vacancies ${whereStr};`;
  const countRes = await db.query(countQuery, params);
  const total = countRes.rows[0]?.total || 0;

  const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const offset = (safePage - 1) * safeLimit;

  const dataParams = [...params, safeLimit, offset];
  const dataQuery = `
    SELECT id, title, slug, department, category_no, scale_of_pay, qualification, age_limit,
           last_date, vacancy_count, job_type, application_fee, location, description, how_to_apply,
           official_notification_url, apply_url, poster_url, is_featured, is_active, display_order,
           COALESCE(view_count, 0) as view_count, blocks, created_at, updated_at
    FROM job_vacancies
    ${whereStr}
    ORDER BY display_order ASC, is_featured DESC, last_date ASC NULLS LAST, id DESC
    LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length};
  `;

  const res = await db.query(dataQuery, dataParams);
  return {
    vacancies: res.rows.map(hydrateJob),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
      hasMore: safePage * safeLimit < total,
    },
  };
}

/**
 * Retrieve vacancies tailored for the sidebar (active, sorted).
 */
async function findSidebarVacancies({ limit = 5 } = {}) {
  const safeLimit = Math.max(1, Math.min(20, parseInt(limit, 10) || 5));
  const query = `
    SELECT id, title, slug, department, category_no, scale_of_pay, last_date,
           vacancy_count, location, poster_url, apply_url, official_notification_url,
           is_featured, is_active, COALESCE(view_count, 0) as view_count
    FROM job_vacancies
    WHERE is_active = true
    ORDER BY display_order ASC, is_featured DESC, last_date ASC NULLS LAST, id DESC
    LIMIT $1;
  `;
  const res = await db.query(query, [safeLimit]);
  return res.rows.map(hydrateJob);
}

/**
 * Find a single vacancy by its unique slug.
 */
async function findBySlug(slug, { onlyActive = false } = {}) {
  let query = `
    SELECT id, title, slug, department, category_no, scale_of_pay, qualification, age_limit,
           last_date, vacancy_count, job_type, application_fee, location, description, how_to_apply,
           official_notification_url, apply_url, poster_url, is_featured, is_active, display_order,
           COALESCE(view_count, 0) as view_count, blocks, created_at, updated_at
    FROM job_vacancies
    WHERE slug = $1
  `;
  const params = [String(slug || '').normalize('NFC').trim().toLowerCase()];

  if (onlyActive) {
    params.push(true);
    query += ` AND is_active = $${params.length}`;
  }

  query += ' LIMIT 1;';
  const res = await db.query(query, params);
  return hydrateJob(res.rows[0] || null);
}

/**
 * Find a single vacancy by its primary key ID.
 */
async function findById(id) {
  const query = `
    SELECT id, title, slug, department, category_no, scale_of_pay, qualification, age_limit,
           last_date, vacancy_count, job_type, application_fee, location, description, how_to_apply,
           official_notification_url, apply_url, poster_url, is_featured, is_active, display_order,
           COALESCE(view_count, 0) as view_count, blocks, created_at, updated_at
    FROM job_vacancies
    WHERE id = $1;
  `;
  const res = await db.query(query, [id]);
  return hydrateJob(res.rows[0] || null);
}

/**
 * Create a new job vacancy.
 */
async function create(data) {
  const finalSlug = await ensureUniqueSlug(data.slug || data.title);
  const blocksJson = data.blocks !== undefined ? JSON.stringify(data.blocks) : '[]';

  const query = `
    INSERT INTO job_vacancies (
      title, slug, department, category_no, scale_of_pay, qualification, age_limit,
      last_date, vacancy_count, job_type, application_fee, location, description, how_to_apply,
      official_notification_url, apply_url, poster_url, is_featured, is_active, display_order, view_count, blocks
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13, $14,
      $15, $16, $17, $18, $19, $20, 0, $21
    )
    RETURNING *;
  `;

  const trimOrNull = (val) => (val && String(val).trim() ? String(val).trim() : null);

  const values = [
    data.title.trim(),
    finalSlug,
    data.department ? String(data.department).trim() : '',
    trimOrNull(data.category_no),
    trimOrNull(data.scale_of_pay),
    trimOrNull(data.qualification),
    trimOrNull(data.age_limit),
    data.last_date || null,
    trimOrNull(data.vacancy_count),
    trimOrNull(data.job_type),
    trimOrNull(data.application_fee),
    trimOrNull(data.location),
    data.description || null,
    data.how_to_apply || null,
    trimOrNull(data.official_notification_url),
    trimOrNull(data.apply_url),
    trimOrNull(data.poster_url),
    parseBool(data.is_featured, false),
    parseBool(data.is_active, true),
    parseInt(data.display_order, 10) || 0,
    blocksJson,
  ];

  const res = await db.query(query, values);
  return hydrateJob(res.rows[0]);
}

/**
 * Update an existing job vacancy (preserving omitted fields cleanly).
 */
async function update(id, data) {
  const existing = await findById(id);
  if (!existing) return null;

  let slug = existing.slug;
  if (data.slug !== undefined && data.slug !== null && String(data.slug).trim()) {
    slug = await ensureUniqueSlug(data.slug, id);
  }

  const pickTrimOrNull = (key) => {
    if (data[key] === undefined) return existing[key] ?? null;
    if (data[key] === null) return null;
    const trimmed = String(data[key]).trim();
    return trimmed ? trimmed : null;
  };

  const blocksJson = data.blocks !== undefined
    ? JSON.stringify(Array.isArray(data.blocks) ? data.blocks : [])
    : JSON.stringify(existing.blocks || []);

  const query = `
    UPDATE job_vacancies
    SET
      title = $1,
      slug = $2,
      department = $3,
      category_no = $4,
      scale_of_pay = $5,
      qualification = $6,
      age_limit = $7,
      last_date = $8,
      vacancy_count = $9,
      job_type = $10,
      application_fee = $11,
      location = $12,
      description = $13,
      how_to_apply = $14,
      official_notification_url = $15,
      apply_url = $16,
      poster_url = $17,
      is_featured = $18,
      is_active = $19,
      display_order = $20,
      blocks = $21::jsonb,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $22
    RETURNING *;
  `;

  const values = [
    data.title !== undefined && String(data.title).trim() ? String(data.title).trim() : existing.title,
    slug,
    data.department !== undefined ? String(data.department || '').trim() : (existing.department || ''),
    pickTrimOrNull('category_no'),
    pickTrimOrNull('scale_of_pay'),
    pickTrimOrNull('qualification'),
    pickTrimOrNull('age_limit'),
    data.last_date !== undefined ? (data.last_date || null) : existing.last_date,
    pickTrimOrNull('vacancy_count'),
    pickTrimOrNull('job_type'),
    pickTrimOrNull('application_fee'),
    pickTrimOrNull('location'),
    data.description !== undefined ? (data.description || null) : existing.description,
    data.how_to_apply !== undefined ? (data.how_to_apply || null) : existing.how_to_apply,
    pickTrimOrNull('official_notification_url'),
    pickTrimOrNull('apply_url'),
    pickTrimOrNull('poster_url'),
    data.is_featured !== undefined ? parseBool(data.is_featured, existing.is_featured) : existing.is_featured,
    data.is_active !== undefined ? parseBool(data.is_active, existing.is_active) : existing.is_active,
    data.display_order !== undefined && data.display_order !== '' ? parseInt(data.display_order, 10) : existing.display_order,
    blocksJson,
    id,
  ];

  const res = await db.query(query, values);
  return hydrateJob(res.rows[0] || null);
}

/**
 * Delete a job vacancy.
 */
async function deleteJob(id) {
  const query = 'DELETE FROM job_vacancies WHERE id = $1 RETURNING *;';
  const res = await db.query(query, [id]);
  return hydrateJob(res.rows[0] || null);
}

/**
 * Toggle active status of a job vacancy.
 */
async function toggleStatus(id, isActive) {
  const query = `
    UPDATE job_vacancies
    SET is_active = $1, updated_at = CURRENT_TIMESTAMP
    WHERE id = $2
    RETURNING *;
  `;
  const res = await db.query(query, [Boolean(isActive), id]);
  return hydrateJob(res.rows[0] || null);
}

/**
 * Atomically increment view count of a job vacancy.
 */
async function incrementViewCount(id) {
  const query = `
    UPDATE job_vacancies
    SET view_count = COALESCE(view_count, 0) + 1
    WHERE id = $1
    RETURNING view_count;
  `;
  const res = await db.query(query, [id]);
  return res.rows[0] ? Number(res.rows[0].view_count) : 0;
}

/**
 * Aggregate summary stats for vacancies.
 */
async function countVacancies() {
  const query = `
    SELECT
      COUNT(*)::int as total,
      COALESCE(SUM(CASE WHEN is_active = true THEN 1 ELSE 0 END), 0)::int as active,
      COALESCE(SUM(view_count), 0)::int as total_views
    FROM job_vacancies;
  `;
  const res = await db.query(query);
  return res.rows[0] || { total: 0, active: 0, total_views: 0 };
}

module.exports = {
  findAll,
  findSidebarVacancies,
  findBySlug,
  findById,
  create,
  update,
  deleteJob,
  toggleStatus,
  incrementViewCount,
  countVacancies,
  ensureUniqueSlug,
};

