import { Card } from '@radix-ui/themes';
import type { Product } from "@/types";
import { SectionHeader } from '@/components/core';
import { ProductMetaContent } from './ProductMetaContent';

interface ProductMetaCardProps {
  product: Product;
  /** ISO time any object in the product was last written, when known. */
  objectsUpdated?: string;
}

export function ProductMetaCard({ product, objectsUpdated }: ProductMetaCardProps) {
  return (
    <Card id="details" size={{ initial: '2', sm: '1' }}>
      <SectionHeader title="Details">
        <ProductMetaContent product={product} objectsUpdated={objectsUpdated} />
      </SectionHeader>
    </Card>
  );
} 