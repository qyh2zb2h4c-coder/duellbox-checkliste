import React from 'react';
import { Image, View } from 'react-native';

// Original-Logos von duellbox.com (Workflow "Duellbox Branding holen").
const signet = require('../../assets/brand/Signet-White.png'); // 530 x 568
const wortmarke = require('../../assets/brand/Wortmarke-White.png'); // 658 x 59

export function Logo({ height = 30 }: { height?: number }) {
  const wmH = height * 0.42;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Image source={signet} style={{ width: (height * 530) / 568, height }} resizeMode="contain" />
      <Image source={wortmarke} style={{ height: wmH, width: (wmH * 658) / 59 }} resizeMode="contain" />
    </View>
  );
}
