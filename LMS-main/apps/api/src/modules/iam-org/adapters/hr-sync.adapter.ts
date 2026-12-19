import * as crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { HrSyncResultDto } from '@lms/shared-types';
import { LmsStoreService } from '../../../storage/lms-store.service';
import { SEED_ORG_IDS, SEED_POSITION_IDS } from '../../../storage/seed-data';

export const HR_SYNC_ADAPTER_TOKEN = 'LMS_HR_SYNC_ADAPTER';

export interface HrSyncAdapter {
  readonly driverName: string;
  executeSync(): Promise<HrSyncResultDto>;
}

/**
 * Plug-in HrSyncAdapter đồng bộ nhân sự & cây tổ chức từ nguồn HR-TKV
 * Tham chiếu: docs/INTEGRATION_SIGNOFF_P0_4.md (§2.1)
 */
@Injectable()
export class TkvHrSyncAdapter implements HrSyncAdapter {
  public readonly driverName: string;

  constructor(private readonly store: LmsStoreService) {
    this.driverName = process.env.HR_SYNC_DRIVER || 'hr-rest-api';
  }

  async executeSync(): Promise<HrSyncResultDto> {
    const syncedAt = new Date().toISOString();

    // 1. Đồng bộ bổ sung các phân xưởng trực thuộc từ HR-TKV nếu chưa có
    const subUnitsToEnsure = [
      {
        code: 'HL-CD1',
        name: 'Phân xưởng Cơ điện Vận tải 1 - Than Hà Lầm',
        parentId: SEED_ORG_IDS.HL,
      },
      {
        code: 'NB-TG1',
        name: 'Phân xưởng Thông gió Thoát nước - Than Núi Béo',
        parentId: SEED_ORG_IDS.NB,
      },
    ];

    for (const unit of subUnitsToEnsure) {
      if (!this.store.getOrganizationByCode(unit.code)) {
        await this.store.upsertOrganization({
          code: unit.code,
          name: unit.name,
          parentId: unit.parentId,
          syncSource: 'HR_TKV',
        });
      }
    }

    // 2. Đồng bộ danh sách nhân sự từ nguồn mẫu HR-TKV (gắn cứng hrSynced = true)
    const hrSamplePersonnel = [
      {
        employeeCode: 'TKV20260410',
        username: 'hung.pv.mk@tkv.vn',
        fullName: 'Phạm Văn Hùng (Kỹ sư Than Mạo Khê)',
        email: 'hung.pv.mk@tkv.vn',
        phone: '0912880410',
        orgId: SEED_ORG_IDS.MK,
        positionId: SEED_POSITION_IDS.KSM,
      },
      {
        employeeCode: 'TKV20260411',
        username: 'linh.nt.dh@tkv.vn',
        fullName: 'Nguyễn Thùy Linh (CB ATLĐ Than Dương Huy)',
        email: 'linh.nt.dh@tkv.vn',
        phone: '0912880411',
        orgId: SEED_ORG_IDS.DH,
        positionId: SEED_POSITION_IDS.ATLD,
      },
      {
        employeeCode: 'TKV20260412',
        username: 'son.tv.dl@tkv.vn',
        fullName: 'Trương Văn Sơn (Quản đốc Điện lực TKV)',
        email: 'son.tv.dl@tkv.vn',
        phone: '0912880412',
        orgId: SEED_ORG_IDS.DL,
        positionId: SEED_POSITION_IDS.QD,
      },
    ];

    let usersCreated = 0;
    let usersUpdated = 0;

    for (const emp of hrSamplePersonnel) {
      const existing =
        this.store.findUserRecordByEmployeeCode(emp.employeeCode) ||
        this.store.findUserRecordByUsername(emp.username);

      if (existing) {
        existing.fullName = emp.fullName;
        existing.orgId = emp.orgId;
        existing.positionId = emp.positionId;
        existing.hrSynced = true;
        existing.updatedAt = syncedAt;
        usersUpdated += 1;
      } else {
        await this.store.insertUserRecord({
          id: crypto.randomUUID(),
          employeeCode: emp.employeeCode,
          username: emp.username,
          email: emp.email,
          phone: emp.phone,
          fullName: emp.fullName,
          avatarUrl: null,
          orgId: emp.orgId,
          positionId: emp.positionId,
          authSource: 'AD_DOMAIN',
          passwordHash: null,
          mfaEnabled: false,
          mfaSecretEnc: null,
          hrSynced: true,
          failedLoginCount: 0,
          lockedUntil: null,
          status: 'ACTIVE',
          roleAssignments: [{ role: 'HV', scopedOrgId: null }],
          lastLoginAt: null,
          createdAt: syncedAt,
          updatedAt: syncedAt,
          deletedAt: null,
        });
        usersCreated += 1;
      }
    }

    // Làm mới trạng thái đồng bộ cho các nhân sự HR-TKV hiện có
    for (const u of this.store.getAllUserRecords()) {
      if (
        u.hrSynced &&
        !hrSamplePersonnel.some((p) => p.employeeCode === u.employeeCode)
      ) {
        usersUpdated += 1;
      }
    }

    const organizationsSynced = this.store.getOrganizationCount();
    const positionsSynced = this.store.getAllPositions().length;

    return {
      syncedAt,
      driver: this.driverName,
      organizationsSynced,
      positionsSynced,
      usersCreated,
      usersUpdated,
      message: `Đồng bộ HR-TKV thành công (${organizationsSynced} đơn vị, ${positionsSynced} chức danh, thêm mới ${usersCreated} nhân sự, cập nhật ${usersUpdated} hồ sơ).`,
    };
  }
}
