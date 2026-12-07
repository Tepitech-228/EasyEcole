import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { ProgressInterceptorService } from './progress-interceptor.service';
import { ToastService } from '../services/toast.service';

describe('ProgressInterceptorService', () => {
  let service: ProgressInterceptorService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProgressInterceptorService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('does not show a generic success notification after a mutation', done => {
    const toastService = TestBed.inject(ToastService);
    spyOn(toastService, 'success');
    const request = new HttpRequest('POST', '/api/v1/bordereaux', {});
    const handler = { handle: () => of(new HttpResponse({ status: 201 })) };

    service.intercept(request, handler).subscribe({
      next: () => {
        expect(toastService.success).not.toHaveBeenCalled();
        done();
      }
    });
  });

  it('re-emits the original HTTP error to local handlers', done => {
    const originalError = new HttpErrorResponse({
      status: 400,
      error: { message: 'Sélectionnez un site actif pour accéder à l’infirmerie' }
    });
    const request = new HttpRequest('GET', '/api/v1/sante/annees-academiques');
    const handler = { handle: () => throwError(originalError) };

    service.intercept(request, handler).subscribe({
      error: error => {
        expect(error).toBe(originalError);
        done();
      }
    });
  });
});
