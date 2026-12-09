-- Bagian diskon per orang (sebanding subtotal item), untuk rincian: item − diskon + service/pajak = total.
alter table date.bill_items add column discount_amount bigint;
