import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JobSource } from '../../../../../src/platform/job-kernel/domain/enums/JobSource.js';
import {
  mapGreenhouseJob,
  type GreenhouseJobDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/greenhouse/GreenhouseMapper.js';
import {
  mapLeverPosting,
  type LeverPostingDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/lever/LeverMapper.js';
import {
  mapAshbyJob,
  type AshbyJobDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/ashby/AshbyMapper.js';
import {
  mapHimalayasJob,
  type HimalayasJobDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/himalayas/HimalayasMapper.js';
import {
  mapJobicyJob,
  type JobicyJobDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/jobicy/JobicyMapper.js';
import {
  mapSmartRecruitersPosting,
  type SmartRecruitersPostingDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/smartrecruiters/SmartRecruitersMapper.js';
import {
  mapRecruiteeOffer,
  type RecruiteeOfferDto,
} from '../../../../../src/modules/discovery/infrastructure/adapters/recruitee/RecruiteeMapper.js';

function loadFixture<T>(name: string): T {
  return JSON.parse(
    readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8')
  ) as T;
}

describe('discovery mappers', () => {
  it('maps Greenhouse jobs', () => {
    const dto = loadFixture<GreenhouseJobDto>('greenhouse-job.json');
    const job = mapGreenhouseJob(dto, 'Stripe');
    expect(job.source).toBe(JobSource.GREENHOUSE);
    expect(job.title).toBe('Frontend Engineer');
    expect(job.applicationUrl).toContain('stripe.com');
    expect(job.applicationDestination).toBe('direct');
    expect(job.employerRequisitionId).toBe('FE-100');
  });

  it('maps Lever postings', () => {
    const dto = loadFixture<LeverPostingDto>('lever-job.json');
    const job = mapLeverPosting(dto, 'Spotify');
    expect(job.source).toBe(JobSource.LEVER);
    expect(job.workplaceType).toBe('REMOTE');
    expect(job.applicationUrl).toContain('/apply');
  });

  it('maps Ashby jobs', () => {
    const dto = loadFixture<AshbyJobDto>('ashby-job.json');
    const job = mapAshbyJob(dto, 'Notion');
    expect(job.source).toBe(JobSource.ASHBY);
    expect(job.workplaceType).toBe('HYBRID');
    expect(job.applicationUrl).toContain('/application');
  });

  it('maps Himalayas jobs', () => {
    const dto = loadFixture<HimalayasJobDto>('himalayas-job.json');
    const job = mapHimalayasJob(dto);
    expect(job?.source).toBe(JobSource.HIMALAYAS);
    expect(job?.workplaceType).toBe('REMOTE');
    expect(job?.location).toContain('United States');
  });

  it('maps Jobicy jobs', () => {
    const dto = loadFixture<JobicyJobDto>('jobicy-job.json');
    const job = mapJobicyJob(dto);
    expect(job?.source).toBe(JobSource.JOBICY);
    expect(job?.applicationDestination).toBe('listing');
  });

  it('maps SmartRecruiters postings', () => {
    const dto = loadFixture<SmartRecruitersPostingDto>('smartrecruiters-job.json');
    const job = mapSmartRecruitersPosting(dto, 'Equinox', 'Equinox');
    expect(job?.source).toBe(JobSource.SMARTRECRUITERS);
    expect(job?.workplaceType).toBe('HYBRID');
    expect(job?.applicationUrl).toContain('jobs.smartrecruiters.com/Equinox/');
  });

  it('maps Recruitee offers', () => {
    const dto = loadFixture<RecruiteeOfferDto>('recruitee-job.json');
    const job = mapRecruiteeOffer(dto, 'Example Co', 'example');
    expect(job?.source).toBe(JobSource.RECRUITEE);
    expect(job?.workplaceType).toBe('HYBRID');
    expect(job?.applicationUrl).toContain('recruitee.com');
  });
});
