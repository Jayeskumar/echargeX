import { Module } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { VendorAccessGuard } from '../vendor-portal/vendor-access.guard';
import { VendorsModule } from '../vendors/vendors.module';
import { AdminCommerceController } from './admin-commerce.controller';
import { BookingsService } from './bookings.service';
import { FinanceService } from './finance.service';
import { LedgerService } from './ledger.service';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceService } from './marketplace.service';
import { MeCommerceController } from './me-commerce.controller';
import { PartnerAccountService } from './partner-account.service';
import { PAYMENT_PROVIDER, SimulatedPaymentProvider, type PaymentProvider } from './payment-provider';
import { PAYOUT_PROVIDER, SimulatedPayoutProvider, type PayoutProvider } from './payout-provider';
import { SessionsService } from './sessions.service';
import { VendorCommerceController } from './vendor-commerce.controller';
import { WalletService } from './wallet.service';

/** Super-app commerce: marketplace, wallet, charging sessions, bookings, partner ledger and revenue. */
@Module({
  imports: [VendorsModule],
  controllers: [MarketplaceController, MeCommerceController, VendorCommerceController, AdminCommerceController],
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): PaymentProvider => {
        switch (config.get('PAYMENT_PROVIDER')) {
          case 'simulated':
            return new SimulatedPaymentProvider();
          // TODO(payments): case 'razorpay': return new RazorpayPaymentProvider(keys from env) — see payment-provider.ts
        }
      },
    },
    {
      provide: PAYOUT_PROVIDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): PayoutProvider => {
        switch (config.get('PAYMENT_PROVIDER')) {
          case 'simulated':
            return new SimulatedPayoutProvider();
          // TODO(payouts): case 'razorpay': return new RazorpayXPayoutProvider(…) — see payout-provider.ts
        }
      },
    },
    WalletService,
    LedgerService,
    PartnerAccountService,
    SessionsService,
    BookingsService,
    MarketplaceService,
    FinanceService,
    VendorAccessGuard,
  ],
})
export class CommerceModule {}
