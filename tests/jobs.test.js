const request = require('supertest');
const app = require('../src/app');

describe('Job Vacancies & Public/Admin Recruitment Desk APIs', () => {
  let agent;
  let csrfToken;

  beforeAll(async () => {
    agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/admin/auth/login')
      .send({ username: 'admin', password: 'AdminKsd@2026!' });
    csrfToken = loginRes.body.csrfToken;
  });

  describe('Public Job Vacancies APIs', () => {
    it('should list seeded active job vacancies via GET /api/v1/jobs', async () => {
      const res = await request(app).get('/api/v1/jobs');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.vacancies)).toBe(true);
      expect(res.body.vacancies.length).toBeGreaterThanOrEqual(4);

      const slugs = res.body.vacancies.map(v => v.slug);
      expect(slugs).toContain('kerala-psc-ldc-bill-collector-kasaragod-2026');
      expect(slugs).toContain('nhm-kasaragod-staff-nurse-medical-officer-2026');

      const first = res.body.vacancies[0];
      expect(first).toHaveProperty('title');
      expect(first).toHaveProperty('department');
      expect(first).toHaveProperty('scale_of_pay');
      expect(first).toHaveProperty('view_count');
      expect(typeof first.view_count).toBe('number');
    });

    it('should retrieve sidebar vacancies list via GET /api/v1/jobs/sidebar', async () => {
      const res = await request(app).get('/api/v1/jobs/sidebar?limit=4');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeLessThanOrEqual(4);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    });

    it('should retrieve single job vacancy by slug and increment view count via GET /api/v1/jobs/:slug', async () => {
      const slug = 'kerala-psc-ldc-bill-collector-kasaragod-2026';
      const beforeRes = await request(app).get(`/api/v1/jobs/${slug}`);
      expect(beforeRes.status).toBe(200);
      expect(beforeRes.body.success).toBe(true);
      const initialViews = beforeRes.body.data.view_count;

      const afterRes = await request(app).get(`/api/v1/jobs/${slug}`);
      expect(afterRes.status).toBe(200);
      expect(afterRes.body.data.view_count).toBe(initialViews + 1);
      expect(afterRes.body.data.title).toContain('Lower Division Clerk');
      expect(afterRes.body.data.apply_url).toContain('thulasi.psc.kerala.gov.in');
    });

    it('should retrieve Malayalam job vacancy by slug', async () => {
      const slug = 'kseb-sub-engineer-meter-reader-malayalam-2026';
      const res = await request(app).get(`/api/v1/jobs/${slug}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toContain('കെ.എസ്.ഇ.ബി');
    });

    it('should create and retrieve a job vacancy with Malayalam title and description via Unicode slug', async () => {
      const malTitle = 'സിവിൽ സപ്ലൈസ് വകുപ്പിൽ ഒഴിവുകൾ — 34,190 രൂപ വരെ ശമ്പളം';
      const malDesc = 'കാസർഗോഡ് ജില്ലയിലെ ഒഴിവുകളിലേക്ക് യോഗ്യരായ ഉദ്യോഗാർത്ഥികളിൽ നിന്ന് അപേക്ഷ ക്ഷണിക്കുന്നു.';

      const createRes = await agent
        .post('/api/v1/admin/jobs')
        .set('X-CSRF-Token', csrfToken)
        .send({
          title: malTitle,
          description: malDesc,
          is_active: true,
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      const created = createRes.body.data;
      expect(created.slug).toContain('സിവിൽ');

      // Simulate browser URL encoding once (as fetch(`/api/v1/jobs/${encodeURIComponent(decodedSlug)}`) does)
      const encodedSlug = encodeURIComponent(created.slug);
      const apiRes = await request(app).get(`/api/v1/jobs/${encodedSlug}`);
      expect(apiRes.status).toBe(200);
      expect(apiRes.body.success).toBe(true);
      expect(apiRes.body.data.title).toBe(malTitle);
      expect(apiRes.body.data.description).toBe(malDesc);

      // Verify detail page renders 200 and decodes pathname before re-encoding
      const pageRes = await request(app).get(`/jobs/${encodedSlug}`);
      expect(pageRes.status).toBe(200);
      expect(pageRes.text).toContain('decodeURIComponent(rawSlug).normalize(\'NFC\')');

      // Cleanup
      await agent.delete(`/api/v1/admin/jobs/${created.id}`).set('X-CSRF-Token', csrfToken);
    });

    it('should return 404 for unknown job vacancy slug', async () => {
      const res = await request(app).get('/api/v1/jobs/non-existent-vacancy-999');
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Frontend Pages & SSR Layout', () => {
    it('should render public job vacancies directory at /jobs with shared layout', async () => {
      const res = await request(app).get('/jobs');
      expect(res.status).toBe(200);
      expect(res.text).toContain('EMPLOYEES SERVICES');
      expect(res.text).toContain('Job Vacancies');
      expect(res.text).toContain('Privacy Policy');
    });

    it('should redirect /vacancies to /jobs', async () => {
      const res = await request(app).get('/vacancies');
      expect(res.status).toBe(302);
      expect(res.header.location).toBe('/jobs');
    });

    it('should render dedicated job vacancy detail page at /jobs/:slug with shared layout', async () => {
      const slug = 'kerala-psc-ldc-bill-collector-kasaragod-2026';
      const res = await request(app).get(`/jobs/${slug}`);
      expect(res.status).toBe(200);
      expect(res.text).toContain('EMPLOYEES SERVICES');
      expect(res.text).toContain('job-detail-card');
      expect(res.text).toContain('Privacy Policy');
    });

    it('should verify homepage includes Job Vacancy sidebar card below Popular Article', async () => {
      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Popular Article');
      expect(res.text).toContain('Job Vacancy');
      expect(res.text).toContain('sidebar-job-vacancies-list');
      expect(res.text).toContain('Latest Download');

      // Check relative order in the sidebar: Popular Article appears before Job Vacancy, and Job Vacancy appears before Latest Download
      const popularIdx = res.text.indexOf('sidebar-popular-articles-list');
      const jobIdx = res.text.indexOf('sidebar-job-vacancies-list');
      const downloadIdx = res.text.indexOf('sidebar-latest-downloads-list');

      expect(popularIdx).toBeGreaterThan(-1);
      expect(jobIdx).toBeGreaterThan(popularIdx);
      expect(downloadIdx).toBeGreaterThan(jobIdx);
    });
  });

  describe('Admin Job Vacancies Management APIs', () => {
    let createdJobId;

    it('should reject unauthenticated admin jobs access', async () => {
      const res = await request(app).get('/api/v1/admin/jobs');
      expect(res.status).toBe(401);
    });

    it('should list all vacancies and stats for authenticated admin', async () => {
      const res = await agent.get('/api/v1/admin/jobs');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.vacancies)).toBe(true);
      expect(res.body.stats).toHaveProperty('total');
      expect(res.body.stats).toHaveProperty('active');
      expect(res.body.stats).toHaveProperty('total_views');
    });

    it('should create a new job vacancy via POST /api/v1/admin/jobs', async () => {
      const newJob = {
        title: 'District Soil Conservation Officer — Kasaragod Circle',
        department: 'Agriculture Development & Farmers Welfare Department',
        category_no: 'Cat. No. 605/2026',
        scale_of_pay: '₹39,500 - ₹83,000',
        qualification: 'Degree in Agricultural Engineering / Civil Engineering',
        age_limit: '18 - 36 years',
        last_date: '2026-12-28',
        vacancy_count: '03 Posts',
        job_type: 'Permanent / Regular State Service',
        location: 'Kasaragod District',
        application_fee: 'Free (Kerala PSC OTR)',
        apply_url: 'https://thulasi.psc.kerala.gov.in',
        description: 'Selection for District Soil Conservation Establishment.',
        is_featured: true,
        is_active: true,
        display_order: 10,
      };

      const res = await agent
        .post('/api/v1/admin/jobs')
        .set('X-CSRF-Token', csrfToken)
        .send(newJob);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.slug).toContain('district-soil-conservation-officer');
      createdJobId = res.body.data.id;
    });

    it('should retrieve created vacancy by ID via GET /api/v1/admin/jobs/:id', async () => {
      const res = await agent.get(`/api/v1/admin/jobs/${createdJobId}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toContain('District Soil Conservation Officer');
      expect(res.body.data.is_featured).toBe(true);
    });

    it('should update vacancy details via PUT /api/v1/admin/jobs/:id', async () => {
      const res = await agent
        .put(`/api/v1/admin/jobs/${createdJobId}`)
        .set('X-CSRF-Token', csrfToken)
        .send({
          title: 'District Soil Conservation Officer (Revised Scale)',
          scale_of_pay: '₹41,300 - ₹87,000',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toContain('(Revised Scale)');
      expect(res.body.data.scale_of_pay).toBe('₹41,300 - ₹87,000');
    });

    it('should toggle vacancy active status via PATCH /api/v1/admin/jobs/:id/status', async () => {
      const res = await agent
        .patch(`/api/v1/admin/jobs/${createdJobId}/status`)
        .set('X-CSRF-Token', csrfToken)
        .send({ is_active: false });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.is_active).toBe(false);

      // Verify public list does not show inactive vacancy
      const publicRes = await request(app).get('/api/v1/jobs');
      const found = publicRes.body.vacancies.find(v => v.id === createdJobId);
      expect(found).toBeUndefined();
    });

    it('should include job vacancies in dashboard stats via GET /api/v1/admin/stats', async () => {
      const res = await agent.get('/api/v1/admin/stats');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('jobVacancies');
      expect(res.body.data).toHaveProperty('activeVacancies');
      expect(res.body.data).toHaveProperty('jobViews');
      expect(res.body.data.jobVacancies).toBeGreaterThanOrEqual(5);
    });

    it('should create and retrieve a job vacancy with modular dynamic blocks', async () => {
      const dynamicJob = {
        title: 'District Assistant Project Coordinator — KSD 2026',
        department: 'District Planning Office Kasaragod',
        blocks: [
          { type: 'alert', title: 'Special Notice', text: 'Walk-in interview on 15th December 2026 at Collectorate Kasaragod.' },
          { type: 'qualification', title: 'Educational Qualifications', text: 'Master Degree in Social Work / Economics with 55% marks.' },
          {
            type: 'table',
            title: 'Schedule of Vacancies & Remuneration',
            headers: ['Post Name', 'Vacancy', 'Honorarium', 'Attachment'],
            rows: [
              ['Project Coordinator', '01', '₹35,000/mo', 'https://example.com/notification.pdf'],
            ],
          },
        ],
        is_active: true,
      };

      const createRes = await agent
        .post('/api/v1/admin/jobs')
        .set('X-CSRF-Token', csrfToken)
        .send(dynamicJob);

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data.id).toBeDefined();
      const dynId = createRes.body.data.id;
      const dynSlug = createRes.body.data.slug;

      // Check admin retrieval
      const adminGetRes = await agent.get(`/api/v1/admin/jobs/${dynId}`);
      expect(adminGetRes.status).toBe(200);
      expect(Array.isArray(adminGetRes.body.data.blocks)).toBe(true);
      expect(adminGetRes.body.data.blocks.length).toBe(3);
      expect(adminGetRes.body.data.blocks[0].type).toBe('alert');

      // Check public retrieval
      const pubRes = await request(app).get(`/api/v1/jobs/${dynSlug}`);
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.blocks).toBeDefined();
      expect(pubRes.body.data.blocks[1].type).toBe('qualification');

      // Check page rendering returns 200 with job detail container
      const pageRes = await request(app).get(`/jobs/${dynSlug}`);
      expect(pageRes.status).toBe(200);
      expect(pageRes.text).toContain('job-detail-card');
      expect(pageRes.text).toContain('EMPLOYEES SERVICES');

      // Cleanup
      await agent.delete(`/api/v1/admin/jobs/${dynId}`).set('X-CSRF-Token', csrfToken);
    });

    it('should create, serve, update and remove files for simplified poster-based job vacancy', async () => {
      // 1. Reject invalid poster file type
      const invalidRes = await agent
        .post('/api/v1/admin/jobs')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'Invalid Poster Upload Test')
        .attach('poster', Buffer.from('not an image'), 'malicious.exe');
      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.success).toBe(false);

      // 2. Create simplified vacancy without department using multipart uploads
      const createRes = await agent
        .post('/api/v1/admin/jobs')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'Hospital Lab Technician — Kasaragod Walk-in 2026')
        .field('description', 'Walk-in interview details inside poster.\nBring original certificates & Bio-data.')
        .field('apply_url', 'https://arogyakeralam.gov.in/apply')
        .field('is_active', 'true')
        .field('is_featured', 'false')
        .attach('poster', Buffer.from('fake png bytes'), 'vacancy_poster.png')
        .attach('attachment', Buffer.from('%PDF-1.4 fake notice'), 'vacancy_notice.pdf');

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      const job = createRes.body.data;
      expect(job.id).toBeDefined();
      expect(job.department).toBe('');
      expect(job.is_active).toBe(true);
      expect(job.is_featured).toBe(false);
      expect(job.poster_url).toMatch(/^\/storage\/job-assets\/.+\.png$/);
      expect(job.official_notification_url).toMatch(/^\/storage\/job-assets\/.+\.pdf$/);
      expect(job.apply_url).toBe('https://arogyakeralam.gov.in/apply');

      // 3. Verify uploaded poster & attachment are served statically
      const posterRes = await request(app).get(job.poster_url);
      expect(posterRes.status).toBe(200);
      const attachRes = await request(app).get(job.official_notification_url);
      expect(attachRes.status).toBe(200);

      // 4. Verify public endpoint & XSS sanitization check
      const pubRes = await request(app).get(`/api/v1/jobs/${job.slug}`);
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.poster_url).toBe(job.poster_url);

      // 5. Update: clear poster, toggle string booleans, clear apply_url
      const updateRes = await agent
        .put(`/api/v1/admin/jobs/${job.id}`)
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'Hospital Lab Technician — Updated')
        .field('description', 'Updated notes & <script>alert(1)</script> safe text')
        .field('apply_url', '')
        .field('remove_poster', 'true')
        .field('is_active', 'false')
        .field('is_featured', 'true');

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.poster_url).toBeNull();
      expect(updateRes.body.data.apply_url).toBeNull();
      expect(updateRes.body.data.is_active).toBe(false);
      expect(updateRes.body.data.is_featured).toBe(true);
      expect(updateRes.body.data.description).not.toContain('<script>');
      expect(updateRes.body.data.official_notification_url).toBe(job.official_notification_url);

      // Cleanup
      const delRes = await agent.delete(`/api/v1/admin/jobs/${job.id}`).set('X-CSRF-Token', csrfToken);
      expect(delRes.status).toBe(200);
    });

    it('should delete vacancy via DELETE /api/v1/admin/jobs/:id', async () => {
      const res = await agent
        .delete(`/api/v1/admin/jobs/${createdJobId}`)
        .set('X-CSRF-Token', csrfToken);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const checkRes = await agent.get(`/api/v1/admin/jobs/${createdJobId}`);
      expect(checkRes.status).toBe(404);
    });
  });
});
