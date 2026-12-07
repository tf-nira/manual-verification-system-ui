import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HeaderComponent } from '../../shared/components/header/header.component';
import { DataStorageService } from '../../core/services/data-storage.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subscription } from 'rxjs';
import { MVS_OFFICER_ROLE_OPTIONS } from '../../app.constants';

interface OfficerOption {
  id: string;
  name: string;
}

type AdminPage = 'retrieve' | 'reassign';

@Component({
  selector: 'app-mvs-admin-verification',
  standalone: true,
  imports: [CommonModule, FormsModule, HeaderComponent],
  templateUrl: './mvs-admin-verification.component.html',
  styleUrls: ['./mvs-admin-verification.component.css']
})
export class MvsAdminVerificationComponent implements OnInit {
  activeAdminPage: AdminPage = 'retrieve';
  regId: string = '';
  verificationResult: { applicationId: string; officerName: string } | null = null;
  reassignmentApplicationId: string = '';
  selectedOfficerRole: string = '';
  selectedOfficerId: string = '';
  readonly officerRoleOptions = MVS_OFFICER_ROLE_OPTIONS;
  officerOptions: OfficerOption[] = [];
  isLoading: boolean = false;
  isLoadingOfficers: boolean = false;
  isReassigning: boolean = false;
  error: string = '';
  private assignedOfficerRequest: Subscription | null = null;
  private officerListRequest: Subscription | null = null;

  constructor(
    private dataService: DataStorageService,
    private router: Router,
    private snackBar: MatSnackBar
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
      this.snackBar.open('Please enter an Application ID', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'top'
      });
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
            this.snackBar.open('Assigned MVS Officer retrieved successfully', 'Close', {
              duration: 3000,
              horizontalPosition: 'center',
              verticalPosition: 'top',
              panelClass: ['success-snackbar']
            });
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
        this.snackBar.open(this.error, 'Close', {
          duration: 4000,
          horizontalPosition: 'center',
          verticalPosition: 'top',
          panelClass: ['error-snackbar']
        });
      }
    });
  }

  showAdminPage(page: AdminPage): void {
    if (this.activeAdminPage === page) {
      return;
    }
    if (this.activeAdminPage === 'retrieve' && page === 'reassign') {
      this.assignedOfficerRequest?.unsubscribe();
      this.assignedOfficerRequest = null;
      this.isLoading = false;
      this.clearSearch();
    }
    if (this.activeAdminPage === 'reassign' && page === 'retrieve') {
      this.clearReassignment();
    }
    this.activeAdminPage = page;
    this.error = '';
    if (page === 'reassign' && this.selectedOfficerRole) {
      this.loadMvsOfficers(this.selectedOfficerRole);
    }
  }

  onOfficerRoleChange(): void {
    this.officerListRequest?.unsubscribe();
    this.officerListRequest = null;
    this.officerOptions = [];
    this.selectedOfficerId = '';
    this.error = '';
    this.isLoadingOfficers = false;

    if (this.selectedOfficerRole) {
      this.loadMvsOfficers(this.selectedOfficerRole);
    }
  }

  private loadMvsOfficers(roleName: string): void {
    this.officerListRequest?.unsubscribe();
    this.officerOptions = [];
    this.selectedOfficerId = '';
    this.isLoadingOfficers = true;
    this.officerListRequest = this.dataService.getMvsOfficers(roleName).subscribe({
      next: (response: unknown) => {
        this.officerListRequest = null;
        this.isLoadingOfficers = false;
        this.officerOptions = this.extractOfficerOptions(response);
        if (this.officerOptions.length === 0) {
          this.error = 'No MVS Officers were returned by the user details service';
        }
      },
      error: (err) => {
        this.officerListRequest = null;
        this.isLoadingOfficers = false;
        this.error = err?.error?.message || 'Failed to load MVS Officers. Please try again.';
        this.snackBar.open(this.error, 'Close', {
          duration: 4000,
          horizontalPosition: 'center',
          verticalPosition: 'top',
          panelClass: ['error-snackbar']
        });
      }
    });
  }

  private extractOfficerOptions(value: unknown): OfficerOption[] {
    const response = this.asRecord(value);
    const responseBody = this.asRecord(response?.['response']);
    const users = responseBody?.['mosipUserDtoList'];
    if (!Array.isArray(users)) {
      return [];
    }

    return users.reduce<OfficerOption[]>((options, item) => {
      const officer = this.asRecord(item);
      if (!officer) {
        return options;
      }

      const userId = officer['userId'];
      const name = officer['name'];
      if (typeof userId === 'string' && userId.trim() && typeof name === 'string' && name.trim()) {
        options.push({ id: userId.trim(), name: name.trim() });
      }
      return options;
    }, []);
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
    if (!this.selectedOfficerId) {
      this.error = this.officerOptions.length
        ? 'Please select an MVS Officer'
        : this.isLoadingOfficers
          ? 'Please wait while MVS Officers are loading'
          : 'No MVS Officers are available for reassignment';
      return;
    }
    const request = {
      regId: this.reassignmentApplicationId.trim(),
      officerRole: this.selectedOfficerRole,
      officerUserId: this.selectedOfficerId
    };
    this.error = '';
    this.isReassigning = true;

    this.dataService.reassignOfficer(request).subscribe({
      next: (response: unknown) => {
        this.isReassigning = false;
        const responseError = this.extractApiError(response);
        if (responseError) {
          this.showReassignmentError(responseError);
          return;
        }

        this.snackBar.open('Officer reassigned successfully', 'Close', {
          duration: 3000,
          horizontalPosition: 'center',
          verticalPosition: 'top',
          panelClass: ['success-snackbar']
        });
        this.reassignmentApplicationId = '';
        this.selectedOfficerId = '';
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
    this.snackBar.open(message, 'Close', {
      duration: 4000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
      panelClass: ['error-snackbar']
    });
  }

  clearReassignment(): void {
    this.reassignmentApplicationId = '';
    this.selectedOfficerRole = '';
    this.selectedOfficerId = '';
    this.officerOptions = [];
    this.officerListRequest?.unsubscribe();
    this.officerListRequest = null;
    this.isLoadingOfficers = false;
    this.error = '';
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
