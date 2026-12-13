@extends('errors::minimal', ['status' => 429])
@section('title', 'Terlalu Banyak Permintaan')
@section('message', 'Anda mencapai batas permintaan sementara. Mohon tunggu beberapa detik sebelum mencoba kembali.')
