import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Catalogue, Quote, QuoteRequest } from './models';

@Injectable({ providedIn: 'root' })
export class QuoteApi {
  private http = inject(HttpClient);

  getCatalogue(): Observable<Catalogue> {
    return this.http.get<Catalogue>('/api/catalogue');
  }

  createQuote(request: QuoteRequest): Observable<Quote> {
    return this.http.post<Quote>('/api/quotes', request);
  }
}
