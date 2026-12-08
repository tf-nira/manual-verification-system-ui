import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HeaderComponent } from '../../shared/components/header/header.component';
import { DataStorageService } from '../../core/services/data-storage.service';
import { Subscription } from 'rxjs';
import { MVS_ADMIN_PAGE, MVS_OFFICER_ROLE_OPTIONS } from '../../app.constants';

interface OfficerOption {
  name: string;
}

type AdminPage = typeof MVS_ADMIN_PAGE[keyof typeof MVS_ADMIN_PAGE];

@Component({
  selector: 'app-mvs-admin-verification',
  standalone: true,
  imports: [CommonModule, FormsModule, HeaderComponent],
  templateUrl: './mvs-admin-verification.component.html',
  styleUrls: ['./mvs-admin-verification.component.css']
})
export class MvsAdminVerificationComponent implements OnInit {
  readonly adminPage = MVS_ADMIN_PAGE;
  activeAdminPage: AdminPage = MVS_ADMIN_PAGE.RETRIEVE;
  regId: string = '';
  verificationResult: { applicationId: string; officerName: string } | null = null;
  reassignmentApplicationId: string = '';
  selectedOfficerRole: string = '';
  selectedOfficerName: string = '';
  readonly officerRoleOptions = MVS_OFFICER_ROLE_OPTIONS;
  officerOptions: OfficerOption[] = [];
  isLoading: boolean = false;
  isReassigning: boolean = false;
  reassignmentSuccess: boolean = false;
  error: string = '';
  private assignedOfficerRequest: Subscription | null = null;

  constructor(
    private dataService: DataStorageService,
    private router: Router
  ) {}

  ngOnInit(): void {
    // Verify user has MVS_ADMIN role
    const role = localStorage.getItem('role');
    if (role !== 'MVS_ADMIN') {
      this.router.navigate(['/application-list']);
    }
  }

  checkStatus(): void {
    const applicationId = this.regId.trim();
    if (!applicationId) {
      this.error = 'Please enter an Application ID';
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.verificationResult = null;

    this.assignedOfficerRequest = this.dataService.getAssignedOfficerDetails(applicationId).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.assignedOfficerRequest = null;
        if (response && response.response) {
          const officerName = this.extractOfficerName(response.response);
          if (officerName) {
            this.verificationResult = {
              applicationId,
              officerName
            };
          } else {
            this.error = 'No assigned MVS Officer name was returned for the given Application ID';
          }
        } else {
          this.error = 'No data found for the given Application ID';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.assignedOfficerRequest = null;
        this.error = err?.error?.message || 'Failed to retrieve the assigned MVS Officer. Please check the Application ID and try again.';
      }
    });
  }

  showAdminPage(page: AdminPage): void {
    if (this.activeAdminPage === page) {
      return;
    }
    if (this.activeAdminPage === MVS_ADMIN_PAGE.RETRIEVE && page === MVS_ADMIN_PAGE.REASSIGN) {
      this.assignedOfficerRequest?.unsubscribe();
      this.assignedOfficerRequest = null;
      this.isLoading = false;
      this.clearSearch();
    }
    if (this.activeAdminPage === MVS_ADMIN_PAGE.REASSIGN && page === MVS_ADMIN_PAGE.RETRIEVE) {
      this.clearReassignment();
    }
    this.activeAdminPage = page;
    this.error = '';
    if (page === MVS_ADMIN_PAGE.REASSIGN && this.selectedOfficerRole) {
      this.loadMvsOfficers(this.selectedOfficerRole);
    }
  }

  onOfficerRoleChange(): void {
    this.clearReassignmentSuccess();
    this.officerOptions = [];
    this.selectedOfficerName = '';
    this.error = '';

    if (this.selectedOfficerRole) {
      this.loadMvsOfficers(this.selectedOfficerRole);
    }
  }

  private loadMvsOfficers(roleName: string): void {
    this.officerOptions = [];
    this.selectedOfficerName = '';
    const storedOfficerList = localStorage.getItem('officerList');
    if (!storedOfficerList) {
      this.error = 'MVS officer list is not available. Please sign in again.';
      return;
    }
    let officerList: unknown;
    try {
      officerList = JSON.parse(storedOfficerList);
    } catch {
      this.error = 'Unable to read the MVS officer list. Please sign in again.';
      return;
    }
    const roleOfficers = this.asRecord(officerList)?.[roleName];
    if (!Array.isArray(roleOfficers)) {
      this.error = `No MVS Officers are configured for ${roleName}`;
      return;
    }
    this.officerOptions = roleOfficers.reduce<OfficerOption[]>((options, item) => {
      const officer = this.asRecord(item);
      const name = officer?.['userName'];
      if (typeof name === 'string' && name.trim()) {
        options.push({ name: name.trim() });
      }
      return options;
    }, []);

    if (this.officerOptions.length === 0) {
      this.error = `No MVS Officers are configured for ${roleName}`;
    }
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  }

  submitReassignment(): void {
    if (this.isReassigning) {
      return;
    }
    if (!this.reassignmentApplicationId.trim()) {
      this.error = 'Please enter an Application ID';
      return;
    }
    if (!this.selectedOfficerName) {
      this.error = this.officerOptions.length
        ? 'Please select an MVS Officer'
        : 'No MVS Officers are available for reassignment';
      return;
    }
    const request = {
      regId: this.reassignmentApplicationId.trim(),
      officerRole: this.selectedOfficerRole,
      officerName: this.selectedOfficerName
    };
    this.error = '';
    this.reassignmentSuccess = false;
    this.isReassigning = true;

    this.dataService.reassignOfficer(request).subscribe({
      next: (response: unknown) => {
        this.isReassigning = false;
        const responseError = this.extractApiError(response);
        if (responseError) {
          this.showReassignmentError(responseError);
          return;
        }

        this.reassignmentSuccess = true;
        this.reassignmentApplicationId = '';
        this.selectedOfficerName = '';
      },
      error: (err) => {
        this.isReassigning = false;
        const responseError = this.extractApiError(err?.error);
        this.showReassignmentError(responseError || 'Failed to reassign the officer. Please try again.');
      }
    });
  }

  private extractApiError(value: unknown): string | null {
    const response = this.asRecord(value);
    if (typeof response?.['message'] === 'string' && response['message'].trim()) {
      return response['message'].trim();
    }

    const errors = response?.['errors'];
    if (Array.isArray(errors) && errors.length > 0) {
      const firstError = this.asRecord(errors[0]);
      return typeof firstError?.['message'] === 'string' && firstError['message'].trim()
        ? firstError['message'].trim()
        : 'Officer reassignment failed';
    }

    return null;
  }

  private showReassignmentError(message: string): void {
    this.error = message;
  }

  clearReassignment(): void {
    this.reassignmentApplicationId = '';
    this.selectedOfficerRole = '';
    this.selectedOfficerName = '';
    this.officerOptions = [];
    this.error = '';
    this.reassignmentSuccess = false;
  }

  clearReassignmentSuccess(): void {
    this.reassignmentSuccess = false;
  }

  private extractOfficerName(value: unknown): string | null {
    if (typeof value === 'string') {
      return value.trim() || null;
    }

    if (!value || typeof value !== 'object') {
      return null;
    }

    const details = value as Record<string, unknown>;
    const givenName = typeof details['givenName'] === 'string' ? details['givenName'].trim() : '';
    const surname = typeof details['surname'] === 'string' ? details['surname'].trim() : '';
    const fullName = [givenName, surname].filter(Boolean).join(' ');
    if (fullName) {
      return fullName;
    }

    for (const key of ['officerName', 'assignedOfficerName', 'assignedOfficerId', 'userId']) {
      const name = details[key];
      if (typeof name === 'string' && name.trim()) {
        return name.trim();
      }
    }

    return null;
  }

  clearSearch(): void {
    this.regId = '';
    this.verificationResult = null;
    this.error = '';
  }
}
